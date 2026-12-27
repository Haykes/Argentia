import { preparePhoto, thumbnail } from './photos.js';
import { $, amount, element } from './ui.js';

export async function readBatch(files, known, capacity, report, aborted = () => false) {
  const photos = [],
    duplicates = [],
    errors = [];
  const seen = new Set(known);
  let full = 0,
    reduced = 0;
  for (const [index, file] of files.entries()) {
    if (aborted()) break;
    report(index + 1, files.length);
    if (photos.length >= capacity) {
      full = files.length - index;
      break;
    }
    try {
      const photo = await preparePhoto(file);
      if (seen.has(photo.id)) {
        duplicates.push(photo.name);
        continue;
      }
      seen.add(photo.id);
      if (photo.blob.size < file.size) reduced++;
      photos.push(photo);
    } catch (error) {
      errors.push((file.name || 'Capture') + ' — ' + error.message);
    }
  }
  const messages = [amount(photos.length, 'capture ajoutée', 'captures ajoutées')];
  if (reduced) messages.push(amount(reduced, 'copie allégée', 'copies allégées'));
  if (duplicates.length) messages.push(amount(duplicates.length, 'doublon ignoré', 'doublons ignorés'));
  if (full) messages.push('Limite atteinte · ' + amount(full, 'fichier non traité', 'fichiers non traités'));
  if (errors.length)
    messages.push(amount(errors.length, 'erreur', 'erreurs') + ' · ' + errors.slice(0, 3).join(' · '));
  return { photos, report: messages.join(' · ') };
}

const viewer = $('#preview');
let album = [],
  position = 0,
  url = null;
function cycle(offset) {
  position = (position + album.length + offset) % album.length;
  if (url) URL.revokeObjectURL(url);
  const photo = album[position];
  url = URL.createObjectURL(photo.blob);
  const image = $('img', viewer);
  image.src = url;
  image.alt = photo.name;
  $('#preview-position').textContent = position + 1 + ' / ' + album.length;
  $('#previous-image').disabled = $('#next-image').disabled = album.length === 1;
}
$('#previous-image').onclick = () => cycle(-1);
$('#next-image').onclick = () => cycle(1);
viewer.onkeydown = (event) => {
  if (event.key === 'ArrowRight') cycle(1);
  if (event.key === 'ArrowLeft') cycle(-1);
};
viewer.onclose = () => {
  $('img', viewer).removeAttribute('src');
  URL.revokeObjectURL(url);
  url = null;
  album = [];
};

export function showPreview(photos, photo) {
  album = photos;
  position = photos.indexOf(photo);
  cycle(0);
  viewer.showModal();
}

export function paintGrid(root, photos, selectable, onSelect) {
  const disposers = [];
  const nodes = photos.map((photo, index) => {
    const card = element('div', undefined, 'frame');
    const button = element('button');
    button.setAttribute('aria-label', 'Agrandir la capture ' + (index + 1) + ' · ' + photo.name);
    const image = element('img');
    image.alt = photo.name;
    button.append(image);
    button.onclick = () => showPreview(photos, photo);
    card.append(button);
    if (selectable) {
      const choice = element('input');
      choice.type = 'checkbox';
      choice.value = photo.id;
      choice.setAttribute('aria-label', 'Sélectionner la capture ' + (index + 1));
      choice.onchange = onSelect;
      card.append(choice);
    }
    disposers.push(thumbnail(image, photo.blob));
    return card;
  });
  root.replaceChildren(...nodes);
  return () => {
    disposers.forEach((clean) => clean());
    root.replaceChildren();
  };
}
