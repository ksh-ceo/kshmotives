'use strict';
// Открыт только один ответ; повторное нажатие закрывает его.
document.querySelectorAll('.faq-question').forEach((button) => {
  button.addEventListener('click', () => {
    const shouldOpen = button.getAttribute('aria-expanded') !== 'true';
    document.querySelectorAll('.faq-question').forEach((other) => {
      const panel = document.getElementById(other.getAttribute('aria-controls'));
      other.setAttribute('aria-expanded', 'false');
      panel.classList.remove('open');
      panel.inert = true;
    });
    if (shouldOpen) {
      const panel = document.getElementById(button.getAttribute('aria-controls'));
      button.setAttribute('aria-expanded', 'true');
      panel.inert = false;
      panel.classList.add('open');
    }
  });
});

const dialog = document.querySelector('.video-dialog');
const player = dialog.querySelector('video');
const errorMessage = dialog.querySelector('.video-error');
let previousFocus;
document.querySelectorAll('.work-media').forEach((button) => {
  button.addEventListener('click', () => {
    previousFocus = button;
    dialog.querySelector('#dialog-title').textContent = button.dataset.title;
    errorMessage.hidden = true;
    player.poster = button.dataset.poster;
    player.src = button.dataset.video;
    dialog.showModal();
    player.play().catch(() => {});
  });
});
player.addEventListener('error', () => { if (dialog.open) errorMessage.hidden = false; });
dialog.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
dialog.addEventListener('close', () => {
  player.pause();
  player.removeAttribute('src');
  player.load();
  errorMessage.hidden = true;
  if (previousFocus) previousFocus.focus();
});

