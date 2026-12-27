import { $, element, amount, toast } from './ui.js';

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

function stats(completed, started, photos) {
  const row = element('div', undefined, 'stats');
  for (const [number, label] of [
    [completed, completed === 1 ? 'Validée' : 'Validées'],
    [started, 'En cours'],
    [photos, photos === 1 ? 'Capture' : 'Captures'],
  ]) {
    const panel = element('div', undefined, 'panel');
    panel.append(element('b', number), label);
    row.append(panel);
  }
  return row;
}

function card(screen, record, open, lines) {
  const article = element('article', undefined, 'panel');
  article.dataset.state = record.done ? 'done' : 'started';
  const state = record.done ? 'Validée' : 'En cours';
  const details = [
    state,
    dateFormat.format(new Date(record.updated)),
    amount(record.photos.length, 'capture'),
  ].join(' · ');
  article.append(element('small', details), element('h3', screen.title));
  lines.push('', screen.title, details);

  const list = element('dl');
  function entry(label, text) {
    if (!text?.trim()) return;
    list.append(element('dt', label), element('dd', text));
    lines.push(label, text);
  }
  screen.fields.forEach((field, index) => entry(field, record.answers[index]));
  entry('Notes', record.notes);
  if (list.childElementCount) article.append(list);

  const edit = element('button', 'Ouvrir la fiche');
  edit.type = 'button';
  edit.setAttribute('aria-label', 'Ouvrir la fiche « ' + screen.title + ' »');
  edit.addEventListener('click', () => open(screen));
  article.append(edit);
  return article;
}

async function copyText(text, content) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Bilan copié sans les images.');
  } catch {
    // Keep a selectable plain-text version available on non-secure origins.
    let field = $('textarea', content);
    if (!field) {
      const fallback = element('div', undefined, 'actions');
      field = element('textarea');
      field.readOnly = true;
      field.rows = 5;
      field.setAttribute('aria-label', 'Bilan à copier manuellement');
      fallback.append(field);
      content.prepend(fallback);
    }
    field.value = text;
    field.focus();
    field.select();
    toast('Texte sélectionné. Utilise la commande Copier de ton appareil.');
  }
}

export function makeSummary(screens, open) {
  const content = $('#summary-content');
  const caption = $('#summary-caption');
  const print = $('#print');
  const copy = $('#copy');
  let text = '';
  print.addEventListener('click', () => window.print());
  copy.addEventListener('click', () => copyText(text, content));

  return (records) => {
    const groups = new Map();
    let completed = 0;
    const unassigned = records.get('inbox')?.photos.length ?? 0;
    let photos = unassigned;
    let count = 0;
    for (const screen of screens) {
      const record = records.get(screen.id);
      if (!record) continue;
      if (!groups.has(screen.area)) groups.set(screen.area, []);
      groups.get(screen.area).push({ screen, record });
      count++;
      if (record.done) completed++;
      photos += record.photos.length;
    }

    content.replaceChildren();
    print.disabled = copy.disabled = count === 0;
    if (!count && unassigned) {
      text = '';
      caption.textContent =
        amount(photos, 'capture importée', 'captures importées') +
        ' · Aucune saisie nécessaire. Pour un bilan texte, ajoute des notes dans une fiche.';
      return;
    }
    if (!count) {
      text = '';
      caption.textContent = 'Retrouve ici tes fiches en cours et validées.';
      const empty = element('div', undefined, 'panel empty');
      const link = element('a', 'Ouvrir le carnet', 'primary');
      link.href = '#carnet';
      empty.append(
        element('h2', 'Ton bilan commence avec une fiche'),
        element('p', 'Ajoute une capture ou note tes premières valeurs dans le carnet.'),
        link,
      );
      content.append(empty);
      return;
    }

    const progress =
      amount(completed, 'fiche validée', 'fiches validées') + ' · ' + amount(count - completed, 'brouillon');
    caption.textContent = progress + '. Les images restent dans ton carnet.';
    content.append(stats(completed, count - completed, photos));
    const lines = ['Argentia · Silver Palace', progress, amount(photos, 'capture')];
    for (const [area, entries] of groups) {
      const heading = element('div', undefined, 'section-title');
      heading.append(element('h2', area));
      const grid = element('div', undefined, 'recap-grid');
      lines.push('', area.toUpperCase());
      for (const { screen, record } of entries) grid.append(card(screen, record, open, lines));
      content.append(heading, grid);
    }
    text = lines.join('\n');
  };
}
