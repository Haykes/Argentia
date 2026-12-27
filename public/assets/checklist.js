import { $, $$, amount } from './ui.js';

const normalize = (text) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('’', "'").toLowerCase().trim();
const states = { empty: 'À faire', started: 'En cours', done: 'Validée' };
const basics = [
  [
    'reputation',
    'Réputation et crise',
    'Échap › Rang de réputation',
    'Montre ton rang, la barre d’EXP et le niveau de crise.',
  ],
  [
    'groupes',
    'Équipe active',
    'T › Partenaires',
    'Une seule vue de ton équipe actuelle avec les niveaux visibles.',
  ],
  [
    'traces',
    'Agenda du jour',
    'F2 › Agenda › Exploration de la ville',
    'Cadre les Traces et les coffres. Si la vitalité est visible, garde-la dans le cadre.',
  ],
];

export function trailComplete(records) {
  return basics.every(([id]) => records.get(id)?.done);
}

export function makeChecklist(screens, records, open) {
  const search = $('#search'),
    status = $('#status'),
    start = $('#start'),
    quick = $('#quick');
  const areas = $$('[data-area]'),
    groups = $$('[data-group]');
  let area = 'quick';
  const index = new Map(screens.map((screen) => [screen.id, screen]));
  const rows = $$('[data-screen]').map((button) => {
    const item = index.get(button.dataset.screen);
    button.onclick = () => open(item);
    const terms = normalize([item.area, item.title, item.path, ...item.fields].join(' '));
    return { button, item, terms };
  });
  const shortcuts = basics.map(([id, title, path, shot]) => {
    const item = { ...index.get(id), title, path, shot };
    const row = rows.find((row) => row.item.id === id);
    const button = row.button.cloneNode(true);
    // Each shortcut targets the same record as the corresponding detailed guide.
    button.removeAttribute('data-screen');
    button.dataset.quickScreen = id;
    $('.row-copy strong', button).textContent = title;
    $('.path', button).textContent = path;
    button.onclick = () => open(item);
    $('[data-step="' + id + '"]').onclick = () => open(item);
    $('#quick-rows').append(button);
    return { item, button };
  });

  function updateButtons(list) {
    for (const { item, button } of list) {
      const record = records.get(item.id);
      const state = record?.done ? 'done' : record ? 'started' : 'empty';
      button.dataset.state = state;
      $('.badge', button).textContent = states[state];
    }
  }

  function filter() {
    const query = normalize(search.value);
    const simple = area === 'quick' && !query;
    const scope = simple ? shortcuts : rows;
    const total = scope.filter((row) => records.get(row.item.id)?.done).length;
    const filterByStatus = (button) => status.value === 'all' || button.dataset.state === status.value;
    let visible = 0;
    for (const { button, item, terms } of rows) {
      const relevant = area === 'quick' || area === '' || item.area === area;
      button.hidden = simple || !relevant || !filterByStatus(button) || !terms.includes(query);
      if (!button.hidden) visible++;
    }
    for (const group of groups) {
      group.hidden = !$('.row:not([hidden])', group);
      $('.fraction', group).textContent =
        $$('.row[data-state=done]', group).length + ' / ' + $$('.row', group).length;
    }
    for (const { button } of shortcuts) {
      button.hidden = !simple || !filterByStatus(button);
      if (!button.hidden) visible++;
    }
    $('#basics').hidden = !simple || visible === 0;
    $('#basics .fraction').textContent =
      shortcuts.filter((row) => records.get(row.item.id)?.done).length + ' / ' + basics.length;
    quick.setAttribute('aria-pressed', String(simple));
    for (const tab of areas)
      tab.setAttribute('aria-pressed', String(tab.dataset.area === (area === 'quick' && query ? '' : area)));
    $('#progress').max = scope.length;
    $('#progress').value = total;
    $('#percent').textContent = Math.round((100 * total) / scope.length) + ' %';
    $('#counts').textContent = total + ' sur ' + scope.length + ' fiches validées';
    $('#start span').textContent =
      total === basics.length ? 'Voir mon bilan' : total ? 'Continuer' : 'Commencer';
    $('#results').textContent = amount(visible, 'fiche affichée', 'fiches affichées');
    $('#no-results').hidden = visible > 0;
    $('#notebook').classList.toggle('simple', simple);
  }
  function select(id) {
    area = id;
    search.value = '';
    status.value = 'all';
    filter();
  }
  search.oninput = filter;
  status.onchange = filter;
  function switchArea(id) {
    select(id);
    const path = id === 'quick' ? '#carnet' : '#carnet?rubrique=' + encodeURIComponent(id);
    history.replaceState(null, '', path);
  }
  quick.onclick = () => switchArea('quick');
  for (const tab of areas) tab.onclick = () => switchArea(tab.dataset.area);
  $('#all-screens').onclick = () => {
    switchArea('');
    search.focus();
  };
  $('#unfilter').onclick = () => {
    switchArea('');
    search.focus();
  };
  start.onclick = () => {
    const next = shortcuts.find(({ item }) => !records.get(item.id)?.done);
    if (next) open(next.item);
    else location.hash = 'bilan';
  };
  function refresh() {
    updateButtons(rows);
    updateButtons(shortcuts);
    filter();
  }
  return { select, refresh };
}
