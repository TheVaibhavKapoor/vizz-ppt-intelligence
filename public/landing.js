// Full-size slide views and the copy button on the landing page.
for (const shot of document.querySelectorAll('[data-full]')) {
  shot.addEventListener('click', () => {
    const dialog = document.createElement('dialog');
    const image = Object.assign(document.createElement('img'), { src: shot.dataset.full, alt: shot.querySelector('img').alt });
    const hint = Object.assign(document.createElement('small'), { textContent: 'Click anywhere or press Esc to close' });
    dialog.append(image, hint);
    dialog.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  });
}

const copy = document.getElementById('copy');
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(document.getElementById('prompt').textContent);
    copy.textContent = 'Copied';
  } catch {
    copy.textContent = 'Select the text to copy';
  }
});
