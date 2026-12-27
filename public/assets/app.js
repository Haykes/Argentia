import { $, $$, wireDialogs } from './ui.js';
import { NotebookStore } from './storage.js';
import { makeChecklist, trailComplete } from './checklist.js';
import { makeEditor } from './editor.js';
import { makeSummary } from './summary.js';
import { makeInbox, makeAlbum, inboxScreen } from './inbox.js';
import { makeHome, initMotion } from './home.js';
import { makeBackups } from './backups.js';

const screens = JSON.parse($('#catalog').textContent);
const records = new Map();
const database = new NotebookStore();
let temporary = false;

function load(entries) {
  records.clear();
  for (const record of entries) records.set(record.id, record);
}
initMotion();
wireDialogs();
try {
  await database.open();
  load(await database.all());
} catch {
  temporary = true;
  $('#warning').textContent =
    'Stockage indisponible. Mode temporaire uniquement. Exporte ta sauvegarde avant de fermer ou recharger cet onglet.';
  $('#warning').hidden = false;
}

const channel =
  !temporary && window.BroadcastChannel
    ? new BroadcastChannel('argentia:' + new URL('../', import.meta.url).pathname)
    : null;
if (channel)
  channel.onmessage = async () => {
    try {
      load(await database.all());
      render();
    } catch (error) {
      $('#warning').textContent = error.message;
      $('#warning').hidden = false;
    }
  };
if (temporary)
  window.addEventListener('beforeunload', (event) => {
    if (records.size) {
      event.preventDefault();
      event.returnValue = true;
    }
  });

const editor = makeEditor(async (record, expectedUpdate) => {
  const wasComplete = trailComplete(records);
  if (!temporary) await database.put(record, expectedUpdate);
  records.set(record.id, record);
  channel?.postMessage('refresh');
  render();
  return !wasComplete && trailComplete(records);
});
const open = (screen) => editor(screen, records.get(screen.id));
const checklist = makeChecklist(screens, records, open);
const home = makeHome(screens, records);
const summary = makeSummary(screens, open);
const album = makeAlbum();
const inbox = makeInbox(records, async (changes) => {
  if (!temporary) await database.putMany(changes);
  for (const { record } of changes) records.set(record.id, record);
  channel?.postMessage('refresh');
  render();
});
const backups = makeBackups([...screens, inboxScreen], records, async (items) => {
  if (!temporary) await database.replace(items);
  load(items);
  $('#import-report').hidden = true;
  channel?.postMessage('refresh');
  render();
});

let route;

function navigate() {
  const [name, query] = location.hash.slice(1).split('?');
  const section = new URLSearchParams(query).get('rubrique');
  route = ['carnet', 'bilan', 'sauvegardes'].includes(name) ? name : 'accueil';
  const landing = route === 'accueil';
  const notebook = $('#notebook');
  notebook.hidden = !landing && route !== 'carnet';
  notebook.classList.toggle('landing', landing);
  $('#quick-guide').hidden = !landing;
  $('#print-list').hidden = landing;
  $('#heading').textContent = landing ? 'Carnet d’enquête' : 'Carnet de captures';
  $('#hero-text').textContent = landing
    ? 'Rassemble tes captures et suis ta progression dans Silver Palace, sans rien saisir.'
    : 'Ajoute tes captures en une seule fois ou ouvre une fiche pour savoir quoi cadrer.';
  for (const page of $$('[data-route]')) page.hidden = page.dataset.route !== route;
  for (const link of $$('nav a')) {
    if (link.hash === '#' + route) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = (landing ? 'Accueil' : $('main > section:not([hidden]) h1').textContent) + ' · Argentia';
  if (landing) checklist.select('quick');
  if (route === 'carnet' && section !== null) {
    checklist.select(!section || screens.some((item) => item.area === section) ? section : 'quick');
  }
  render();
}

function render() {
  checklist.refresh();
  if (route === 'accueil') home();
  inbox(route);
  album(route === 'bilan' ? records : new Map());
  if (route === 'bilan') summary(records);
  else $('#summary-content').replaceChildren();
  if (route === 'sauvegardes') backups();
}

window.addEventListener('hashchange', () => {
  navigate();
  $('#main').focus({ preventScroll: true });
  window.scrollTo(0, 0);
});
navigate();
document.body.dataset.ready = 'true';
