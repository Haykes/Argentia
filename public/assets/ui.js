export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

let messageTimer;
export function toast(text, celebrate = false) {
  const message = $('#toast');
  $('#toast-text').textContent = text;
  message.classList.toggle('celebrate', celebrate);
  if (!message.hidden) {
    // Restart the seal on consecutive saves, even when the previous burst has finished.
    message.hidden = true;
    message.getAnimations();
  }
  message.hidden = false;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => {
    message.hidden = true;
  }, 3500);
}

export function confirmAction(title, text, label) {
  const dialog = $('#confirm-action');
  $('#confirm-title').textContent = title;
  $('#confirm-text').textContent = text;
  $('[data-confirm]').textContent = label;
  dialog.returnValue = '';
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
    dialog.showModal();
  });
}

export function wireDialogs() {
  $('.skip').onclick = () => $('#main').focus();
  $('#print-list').onclick = () => window.print();
  $('[data-confirm]').onclick = () => $('#confirm-action').close('ok');
  $('#help').onclick = () => $('#guide').showModal();
  for (const dialog of $$('dialog')) {
    $('[data-close]', dialog).onclick = () => {
      if (dialog.requestClose) dialog.requestClose();
      else if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
    };
  }
}

export function amount(n, singular, plural = singular + 's') {
  return n + ' ' + (n === 1 ? singular : plural);
}
