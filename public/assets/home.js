import { $, $$, amount, toast } from './ui.js';

export function initMotion() {
  const button = $('#motion');
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const key = 'argentia:motion:' + new URL('../', import.meta.url).pathname;
  let muted = false;
  try {
    muted = localStorage.getItem(key) === 'off';
  } catch {
    // The animation switch also works with browser storage blocked.
  }

  function apply() {
    const active = !muted && !media.matches;
    document.body.dataset.motion = active ? 'on' : 'off';
    button.setAttribute('aria-pressed', String(active));
    button.disabled = media.matches;
    button.title = media.matches
      ? 'Animations réduites par ton appareil'
      : active
        ? 'Désactiver les animations'
        : 'Activer les animations';
  }
  media.addEventListener('change', apply);
  window.addEventListener('storage', (event) => {
    if (event.key !== key && event.key !== null) return;
    muted = event.newValue === 'off';
    apply();
  });
  button.onclick = () => {
    muted = !muted;
    apply();
    try {
      localStorage.setItem(key, document.body.dataset.motion);
    } catch {
      toast('Réglage conservé pour cet onglet seulement.');
    }
  };
  apply();
}

export function makeHome(screens, records) {
  const areas = $$('[data-explore]').map((card) => ({
    card,
    items: screens.filter((screen) => screen.area === card.dataset.explore),
  }));
  const stamps = $$('[data-step]');
  const caption = $('#album-count');
  const emptyCaption = caption.textContent;
  $('#home-print').onclick = () => window.print();

  return () => {
    for (const { card, items } of areas) {
      const completed = items.filter(({ id }) => records.get(id)?.done).length;
      const complete = completed === items.length;
      card.classList.toggle('finished', complete);
      $('.tally', card).textContent = complete
        ? 'Rubrique terminée'
        : (completed ? completed + ' / ' : '') + amount(items.length, 'fiche');
    }

    let total = 0;
    for (const stamp of stamps) {
      const entry = records.get(stamp.dataset.step);
      if (entry?.done) total++;
      stamp.dataset.state = entry?.done ? 'done' : entry ? 'started' : 'empty';
      $('small', stamp).textContent = entry?.done ? 'Validée' : entry ? 'En cours' : 'À faire';
    }
    const finished = total === stamps.length;
    $('.trail').classList.toggle('finished', finished);
    $('#trail-count').textContent = total + ' sur ' + stamps.length + ' fiches validées';
    $('#trail-title').textContent = finished ? 'Parcours terminé !' : 'Tes premiers pas';
    const count = [...records.values()].reduce((sum, item) => sum + item.photos.length, 0);
    caption.textContent = count
      ? amount(count, 'capture') + ' dans ta galerie. Retrouve tes notes et exporte ton bilan.'
      : emptyCaption;
  };
}
