import { $, $$, amount, confirmAction, element, toast } from './ui.js';
import { readBatch, paintGrid } from './batch.js';
import { MAX_INBOX } from './storage.js';

export const inboxScreen = { id: 'inbox', fields: [] };
const blank = (id) => ({ id, answers: [], notes: '', photos: [], done: false });
const change = (id, old, photos, done = false) => ({
  record: { ...(old ?? blank(id)), photos, done, updated: new Date().toISOString() },
  expectedUpdate: old?.updated ?? null,
});

export function makeInbox(records, save) {
  const gallery = $('#inbox-grid'),
    panel = $('#inbox'),
    input = $('#batch-input');
  const uploading = $('#batch-progress'),
    report = $('#import-report');
  const toolbar = $('#sorting'),
    selectAll = $('#check-all'),
    target = $('#target-screen');
  const organize = $('#organize'),
    showAll = $('#show-all');
  let cleaning,
    sorting = false,
    expanded = false,
    busy = false;
  const getInbox = () => records.get('inbox')?.photos ?? [];

  function notice(text) {
    report.hidden = !text;
    report.textContent = text;
  }
  function checks() {
    return $$('input[type=checkbox]', gallery);
  }
  function updateSelection() {
    const selected = checks().filter((c) => c.checked).length;
    selectAll.checked = selected > 0 && selected === getInbox().length;
    selectAll.indeterminate = selected > 0 && !selectAll.checked;
    $('#move').disabled = !selected || !target.value || busy;
    $('#remove-photos').disabled = !selected || busy;
  }
  function render(route) {
    cleaning?.();
    const photos = getInbox();
    if (!photos.length) sorting = expanded = false;
    panel.dataset.count = String(photos.length);
    panel.hidden = !photos.length;
    if (!['carnet', 'accueil'].includes(route) || !photos.length) return;
    $('.fraction', panel).textContent = String(photos.length);
    toolbar.hidden = !sorting;
    organize.textContent = sorting ? 'Fermer le classement' : 'Classer ou retirer';
    organize.setAttribute('aria-expanded', String(sorting));
    gallery.classList.toggle('compact', !expanded && !sorting);
    showAll.hidden = sorting || photos.length <= 6;
    showAll.textContent = expanded ? 'Réduire la galerie' : 'Afficher les ' + photos.length + ' captures';
    cleaning = paintGrid(gallery, photos, sorting, updateSelection);
    updateSelection();
  }
  organize.onclick = () => {
    sorting = !sorting;
    render('carnet');
  };
  showAll.onclick = () => {
    expanded = !expanded;
    render('carnet');
  };
  selectAll.onchange = () => {
    for (const box of checks()) box.checked = selectAll.checked;
    updateSelection();
  };
  target.onchange = updateSelection;

  async function organizeSelection(destination) {
    if (busy) return;
    const ids = new Set(
      checks()
        .filter((c) => c.checked)
        .map((c) => c.value),
    );
    if (!ids.size) return;
    const old = records.get('inbox');
    const batch = old.photos.filter((p) => ids.has(p.id));
    const changes = [
      change(
        'inbox',
        old,
        old.photos.filter((p) => !ids.has(p.id)),
      ),
    ];
    busy = true;
    updateSelection();
    try {
      if (destination) {
        const prior = records.get(destination);
        const images = new Map((prior?.photos ?? []).map((p) => [p.id, p]));
        for (const photo of batch) images.set(photo.id, photo);
        if (images.size > 64) throw new Error('Une fiche peut contenir 64 captures. Réduis la sélection.');
        changes.push(change(destination, prior, [...images.values()], true));
      } else if (
        !(await confirmAction(
          'Retirer les captures ?',
          amount(batch.length, 'capture sélectionnée', 'captures sélectionnées') +
            '. Seules les copies du carnet seront supprimées.',
          'Retirer',
        ))
      )
        return;
      await save(changes);
      notice('');
      toast(
        destination ? 'Fiche validée · ' + target.selectedOptions[0].textContent : 'Sélection retirée',
        !!destination,
      );
    } catch (error) {
      notice(error.message);
    } finally {
      busy = false;
      updateSelection();
    }
  }
  $('#move').onclick = () => organizeSelection(target.value);
  $('#remove-photos').onclick = () => organizeSelection('');

  async function add(files) {
    if (!files.length || busy || $('dialog[open]')) return;
    const old = records.get('inbox');
    const current = old?.photos ?? [];
    const existing = [...records.values()].flatMap((r) => r.photos.map((photo) => photo.id));
    let aborted = false,
      committing = false;
    busy = true;
    notice('');
    const cancel = $('#cancel-batch');
    cancel.disabled = false;
    uploading.oncancel = (event) => {
      event.preventDefault();
      if (!committing) {
        aborted = true;
        cancel.disabled = true;
        $('#batch-count').textContent = 'Annulation…';
      }
    };
    uploading.showModal();
    try {
      const result = await readBatch(
        files,
        existing,
        MAX_INBOX - current.length,
        (n, total) => {
          $('#batch-bar').max = total;
          $('#batch-bar').value = n;
          $('#batch-count').textContent = n + ' sur ' + total + ' · Vérification et optimisation';
        },
        () => aborted,
      );
      if (aborted) {
        notice('Import annulé. Ton carnet reste inchangé.');
        return;
      }
      committing = true;
      cancel.disabled = true;
      $('#batch-count').textContent = 'Enregistrement sur cet appareil…';
      if (result.photos.length) await save([change('inbox', old, [...current, ...result.photos])]);
      notice(result.report);
      if (result.photos.length)
        toast(amount(result.photos.length, 'capture ajoutée', 'captures ajoutées'), true);
    } catch (error) {
      notice('Import non enregistré. ' + error.message);
    } finally {
      busy = false;
      uploading.close();
      if (!report.hidden) report.scrollIntoView({ block: 'nearest' });
    }
  }
  $('#import-photos').disabled = false;
  $('#import-photos').onclick = () => input.click();
  input.onchange = () => {
    const batch = Array.from(input.files);
    input.value = '';
    void add(batch);
  };
  window.addEventListener('beforeunload', (event) => {
    if (busy) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  const home = $('#notebook');
  const canDrop = () => !home.hidden && !$('dialog[open]');
  window.addEventListener('dragover', (event) => {
    if (!canDrop() || !event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    home.classList.add('receiving');
  });
  window.addEventListener('dragleave', (event) => {
    if (!event.relatedTarget) home.classList.remove('receiving');
  });
  window.addEventListener('drop', (event) => {
    home.classList.remove('receiving');
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    if (canDrop()) void add(Array.from(event.dataTransfer.files));
  });
  window.addEventListener('paste', (event) => {
    if (canDrop() && event.clipboardData.files.length) {
      event.preventDefault();
      void add(Array.from(event.clipboardData.files));
    }
  });
  return render;
}

export function makeAlbum() {
  const root = $('#summary-photos');
  let release;
  return (records) => {
    release?.();
    release = null;
    root.replaceChildren();
    const photos = [...records.values()].flatMap((record) => record.photos);
    root.hidden = !photos.length;
    if (root.hidden) return;
    const grid = element('div', undefined, 'thumbnails');
    root.append(
      element('h2', 'Mes captures'),
      element(
        'p',
        'Parcours tes images avec les flèches. Elles restent privées et ne figurent ni dans le PDF ni dans le texte copié.',
        'helper',
      ),
      grid,
    );
    release = paintGrid(grid, photos, false);
  };
}
