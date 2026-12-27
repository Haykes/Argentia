import { $, amount, confirmAction, toast } from './ui.js';
import { encodeBackup, decodeBackup } from './storage.js';
import { importLegacy } from './legacy.js';

const mib = 1024 * 1024;
const backupInput = $('#import-backup');
const download = $('[data-export]');
const reset = $('#clear');
const choose = $('#pick-backup');
const message = $('#backup-message');

function hasContent(record) {
  return record.id !== 'inbox' || record.photos.length > 0 || record.notes.trim().length > 0;
}

export function makeBackups(screens, records, replace) {
  let busy = false;

  function render() {
    const all = [...records.values()].filter(hasContent);
    const photos = all.flatMap((record) => record.photos);
    const size = photos.reduce((sum, p) => sum + p.blob.size, 0);
    const units = (size / mib).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
    $('#size').textContent = [
      amount(
        all.filter((record) => record.id !== 'inbox').length,
        'fiche enregistrée',
        'fiches enregistrées',
      ),
      amount(photos.length, 'capture'),
      units + ' Mio d’images',
    ].join(' · ');
    choose.disabled = busy;
    reset.disabled = download.disabled = busy || !all.length;
  }

  async function perform(task) {
    if (busy) return;
    busy = true;
    message.textContent = '';
    render();
    try {
      await task();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      busy = false;
      render();
    }
  }

  download.onclick = () =>
    perform(async () => {
      const includeImages = $('#include-images').checked;
      const items = [...records.values()]
        .map((item) => (includeImages ? item : { ...item, photos: [] }))
        .filter(hasContent);
      if (!items.length)
        throw new Error(
          'Ton carnet contient uniquement des captures. Coche « Inclure les images » pour les sauvegarder.',
        );
      const blob = await encodeBackup(items);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download =
        (includeImages ? 'argentia-' : 'argentia-sans-images-') +
        new Date().toISOString().slice(0, 10) +
        (blob.type === 'application/json' ? '.json' : '.argentia');
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    });
  reset.onclick = () =>
    perform(async () => {
      if (
        await confirmAction(
          'Effacer le carnet local ?',
          'Cette opération est définitive. Pense à exporter tes données avant de continuer.',
          'Tout effacer',
        )
      ) {
        await replace([]);
        toast('Carnet effacé');
      }
    });
  choose.onclick = () => backupInput.click();
  backupInput.onchange = () => {
    const file = backupInput.files[0];
    backupInput.value = '';
    if (!file) return;
    void perform(async () => {
      // Probe the legacy format only after the modern parser has rejected the format.
      let legacy = false;
      let data;
      try {
        data = await decodeBackup(file, screens);
      } catch (error) {
        if (file.size > 16 * mib || !/^\s*\{/.test(await file.slice(0, 512).text())) throw error;
        const old = await file
          .text()
          .then((text) => JSON.parse(text))
          .catch(() => null);
        if (!old?.audit || 'format' in old) throw error;
        legacy = true;
        data = importLegacy(old, screens);
      }
      data = data.filter(hasContent);
      if (!data.length) throw new Error('La sauvegarde est vide. Ton carnet reste inchangé.');
      const title = legacy ? 'Importer les anciennes fiches ?' : 'Restaurer le carnet ?';
      const details = legacy
        ? 'Import partiel. Seules les fiches de relevé et leurs notes seront reprises. '
        : '';
      const prompt =
        details +
        amount(
          data.filter((record) => record.id !== 'inbox').length,
          'fiche à importer',
          'fiches à importer',
        ) +
        ' · ' +
        amount(
          data.reduce((n, r) => n + r.photos.length, 0),
          'capture',
        ) +
        '. Le contenu actuel sera remplacé, y compris les captures.';
      if (await confirmAction(title, prompt, 'Restaurer')) {
        await replace(data);
        toast('Restauration terminée');
      }
    });
  };
  return render;
}
