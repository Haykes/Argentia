import { thumbnail } from './photos.js';
import { readBatch, showPreview } from './batch.js';
import { $, $$, element, confirmAction, toast } from './ui.js';

export function makeEditor(save) {
  const dialog = $('#editor');
  const gallery = $('#gallery');
  const input = $('#photos');
  const notes = $('[name=notes]', dialog);
  const drop = $('#drop');
  const cleaners = new Map();
  let originalUpdate;
  const message = $('#edit-message');
  let photos = [],
    screen,
    dirty = false,
    busy = false;

  function busyState(value) {
    busy = value;
    for (const node of $$('button,textarea', dialog)) node.disabled = value;
    dialog.setAttribute('aria-busy', String(value));
  }
  function feedback(text = '') {
    message.hidden = !text;
    message.textContent = text;
  }

  function showPhoto(photo) {
    const box = element('div', undefined, 'photo');
    const image = element('img');
    cleaners.set(photo.id, thumbnail(image, photo.blob));
    image.alt = photo.name;
    const view = element('button');
    view.setAttribute('aria-label', 'Agrandir ' + photo.name);
    view.append(image);
    view.onclick = () => showPreview(photos, photo);
    const remove = element('button', '×');
    remove.setAttribute('aria-label', 'Retirer ' + photo.name);
    remove.onclick = () => {
      photos = photos.filter((item) => item.id !== photo.id);
      cleaners.get(photo.id)?.();
      cleaners.delete(photo.id);
      box.remove();
      dirty = true;
      $('#choose').focus();
    };
    box.append(view, remove);
    gallery.append(box);
  }

  async function addFiles(files) {
    if (busy || !files.length) return;
    feedback();
    busyState(true);
    try {
      const result = await readBatch(
        files,
        photos.map((photo) => photo.id),
        64 - photos.length,
        (n, total) => feedback('Préparation · ' + n + ' / ' + total),
      );
      photos.push(...result.photos);
      result.photos.forEach(showPhoto);
      if (result.photos.length) dirty = true;
      feedback(result.photos.length === files.length ? '' : result.report);
    } catch (error) {
      feedback(error.message);
    } finally {
      busyState(false);
    }
  }

  async function submit(done) {
    if (busy) return;
    feedback();
    busyState(true);
    const record = {
      id: screen.id,
      done,
      notes: notes.value,
      answers: $$('.fields textarea', dialog).map((area) => area.value),
      updated: new Date().toISOString(),
      photos: [...photos],
    };
    try {
      const completedTrail = await save(record, originalUpdate);
      dirty = false;
      dialog.close();
      const result = completedTrail
        ? 'Bravo, tes trois premières fiches sont validées !'
        : 'Fiche validée · ' + screen.title;
      toast(done ? result : 'Brouillon enregistré', done);
    } catch (error) {
      feedback(error.message);
    } finally {
      busyState(false);
    }
  }

  $('#choose').onclick = () => input.click();
  input.onchange = () => {
    const files = Array.from(input.files);
    input.value = '';
    void addFiles(files);
  };
  drop.ondragover = (event) => {
    event.preventDefault();
    drop.classList.add('drag');
  };
  drop.ondragleave = () => drop.classList.remove('drag');
  dialog.ondrop = (event) => {
    event.preventDefault();
    drop.classList.remove('drag');
    void addFiles(Array.from(event.dataTransfer.files));
  };
  dialog.onpaste = (event) => {
    if (event.clipboardData.files.length) {
      event.preventDefault();
      void addFiles(Array.from(event.clipboardData.files));
    }
  };
  dialog.oninput = (event) => {
    if (event.target === input) return;
    dirty = true;
  };
  dialog.oncancel = async (event) => {
    if (busy || dirty) {
      event.preventDefault();
      if (
        !busy &&
        (await confirmAction(
          'Fermer sans enregistrer ?',
          'Les modifications apportées à cette fiche seront perdues.',
          'Abandonner',
        ))
      )
        dialog.close();
    }
  };
  dialog.onclose = () => {
    dirty = false;
    cleaners.forEach((clean) => clean());
    cleaners.clear();
    photos = [];
    gallery.replaceChildren();
    $('.fields', dialog).replaceChildren();
    notes.value = '';
  };
  window.addEventListener('beforeunload', (event) => {
    if (dirty || busy) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  $('[data-save]').onclick = () => submit(false);
  $('[data-complete]').onclick = () => submit(true);

  return function openEditor(item, record) {
    if (dialog.open) return;
    screen = item;
    originalUpdate = record?.updated ?? null;
    dirty = false;
    feedback();
    $('#edit-area').textContent = item.area;
    $('#edit-title').textContent = item.title;
    $('#edit-path').textContent = item.path;
    $('#shot').textContent = item.shot;
    $('#hint').textContent = item.hint;
    $('.hint', dialog).open = false;
    notes.value = record?.notes ?? '';
    $('#more-fields').open = Boolean(notes.value || record?.answers.some((value) => value.trim()));
    $('[data-save]').textContent = record?.done ? 'Repasser en brouillon' : 'Enregistrer';
    $('.fields', dialog).replaceChildren(
      ...item.fields.map((text, index) => {
        const label = element('label', text);
        const area = element('textarea');
        area.name = 'f' + index;
        area.rows = 2;
        area.maxLength = 10000;
        area.value = record?.answers[index] ?? '';
        label.append(area);
        return label;
      }),
    );
    photos = [...(record?.photos ?? [])];
    photos.forEach(showPhoto);
    dialog.showModal();
    $('.modal-body', dialog).scrollTop = 0;
  };
}
