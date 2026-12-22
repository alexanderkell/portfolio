// Click a picture to see all of it. Arrow keys, swipes and buttons move along.
const photos = [...document.querySelectorAll('.photos a')];
const dialog = document.querySelector('dialog');
const image = dialog.querySelector('img');
let current = 0;

function show(i) {
  current = (i + photos.length) % photos.length;
  const link = photos[current];
  image.removeAttribute('src');
  image.src = link.href;
  image.alt = link.querySelector('img').alt;
  dialog.querySelector('figcaption').textContent = link.dataset.caption;
}

photos.forEach((link, i) => link.addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  show(i);
  dialog.showModal();
}));
for (const b of dialog.querySelectorAll('.prev, .next')) b.hidden = photos.length < 2;
dialog.querySelector('.prev').onclick = () => show(current - 1);
dialog.querySelector('.next').onclick = () => show(current + 1);
dialog.querySelector('.close').onclick = () => dialog.close();
dialog.querySelector('figure').onclick = (e) => { if (e.target !== image) dialog.close(); };
dialog.onkeydown = (e) => {
  if (e.key === 'ArrowLeft') show(current - 1);
  if (e.key === 'ArrowRight') show(current + 1);
};
let startX;
dialog.addEventListener('touchstart', (e) => { startX = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
dialog.addEventListener('touchend', (e) => {
  const moved = startX == null ? 0 : e.changedTouches[0].clientX - startX;
  if (Math.abs(moved) > 50) show(current + (moved < 0 ? 1 : -1));
});
