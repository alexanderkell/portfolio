const $ = (s) => document.querySelector(s);
const list = $('#photos');
let site;
let waiting = []; // files still being added
let timer;        // set while a change hasn't been saved yet

let clearStatus;
function status(text, error = false) {
  clearTimeout(clearStatus);
  $('#status').textContent = text;
  $('#status').className = error ? 'error' : '';
  if (text === 'Saved') clearStatus = setTimeout(() => { $('#status').textContent = ''; }, 1500);
}

async function api(method, route, body) {
  let res;
  try {
    res = await fetch(`/api/${route}`, { method, headers: { 'x-admin': '1' }, body });
  } catch {
    throw new Error('Can’t reach the editor. Check that the Start Portfolio window is still open.');
  }
  const out = await res.json();
  if (!res.ok) throw new Error(out.error);
  return out;
}
const attempt = async (fn) => { try { return await fn(); } catch (e) { status(e.message, true); } };

async function saveNow() {
  clearTimeout(timer);
  timer = null;
  await api('PUT', 'site', JSON.stringify(site));
}
function save() {
  clearTimeout(timer);
  status('Saving…');
  timer = setTimeout(() => attempt(async () => { await saveNow(); if (!timer) status('Saved'); }), 400);
}
window.addEventListener('beforeunload', (e) => { if (timer || waiting.length) e.preventDefault(); });

function button(label, title, onclick, disabled = false) {
  const b = document.createElement('button');
  Object.assign(b, { type: 'button', textContent: label, title, ariaLabel: title, disabled, onclick });
  return b;
}

// Newest first; pictures without a date keep their order at the end.
function sort() {
  if (site.order === 'newest') site.photos.sort((a, b) => (b.taken || '').localeCompare(a.taken || ''));
}

function setOrder(order) {
  site.order = order;
  $('#order').value = order;
}

function move(from, to) {
  setOrder('own');
  site.photos.splice(to, 0, ...site.photos.splice(from, 1));
  draw();
  save();
}

function draw() {
  const undated = site.photos.filter((p) => !p.taken).length;
  $('#ordering').hidden = !site.photos.length;
  $('#undated').textContent = undated && site.order === 'newest'
    ? `${undated} of ${site.photos.length} pictures have no date, so they come last. Drop the original files in again to add their dates (they won’t be added twice), or type a date under each picture.` : '';
  list.replaceChildren(...site.photos.map((photo, i) => {
    const li = document.createElement('li');
    li.draggable = true;
    const img = Object.assign(new Image(), { src: `/photos/${photo.id}-s.webp`, alt: photo.caption || `Picture ${i + 1}`, draggable: false });
    const row = document.createElement('div');
    const remove = button('Remove', `Remove picture ${i + 1}`, () => {
      // First click asks, second click removes.
      if (remove.textContent === 'Remove') {
        remove.textContent = 'Sure?';
        setTimeout(() => { remove.textContent = 'Remove'; }, 4000);
        return;
      }
      site.photos.splice(site.photos.indexOf(photo), 1);
      draw();
      save();
    });
    row.append(
      button('←', `Move picture ${i + 1} earlier`, () => move(i, i - 1), i === 0),
      button('→', `Move picture ${i + 1} later`, () => move(i, i + 1), i === site.photos.length - 1),
      remove,
    );
    const caption = Object.assign(document.createElement('input'), { value: photo.caption, placeholder: 'Caption (optional)', ariaLabel: `Caption for picture ${i + 1}` });
    caption.oninput = () => { photo.caption = caption.value; save(); };
    caption.onfocus = () => { li.draggable = false; };
    caption.onblur = () => { li.draggable = true; };
    const date = Object.assign(document.createElement('input'), { type: 'date', value: (photo.taken || '').slice(0, 10), max: '9999-12-31', ariaLabel: `Date picture ${i + 1} was taken` });
    // Sort once the date is finished, not while it is being typed.
    date.onblur = () => {
      if (date.value === (photo.taken || '').slice(0, 10)) return;
      photo.taken = date.value ? `${date.value}T12:00:00` : '';
      sort();
      draw();
      save();
    };
    li.append(img, row, caption, date);
    return li;
  }), ...waiting.map((file) => {
    const li = document.createElement('li');
    li.append(Object.assign(document.createElement('div'), { className: 'waiting', textContent: `Adding ${file.name}…` }));
    return li;
  }));
}

// Drag a picture onto another to reorder.
let from = null;
const at = (e) => { const li = e.target.closest?.('#photos li'); return li?.draggable ? [...list.children].indexOf(li) : -1; };
const unmark = () => list.querySelectorAll('.over').forEach((x) => x.classList.remove('over'));
list.ondragstart = (e) => {
  from = at(e);
  if (from < 0) { from = null; return; }
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', '');
  list.children[from].classList.add('dragging');
};
list.ondragover = (e) => {
  if (from === null) return;
  e.preventDefault();
  unmark();
  list.children[at(e)]?.classList.add('over');
};
list.ondrop = (e) => {
  if (from === null) return;
  e.preventDefault();
  const to = at(e);
  if (to >= 0 && to !== from) move(from, to);
};
list.ondragend = () => { from = null; unmark(); list.querySelectorAll('.dragging').forEach((x) => x.classList.remove('dragging')); };

async function add(files) {
  if (!files.length) return;
  waiting.push(...files);
  draw();
  const failed = [];
  let added = 0;
  let known = 0;
  for (const file of files) {
    status(`Adding ${file.name}…`);
    try {
      const { existing, ...photo } = await api('POST', 'photos', file);
      const match = site.photos.find((p) => p.id === photo.id);
      if (match) { match.taken = photo.taken; known++; } else { site.photos.push(photo); added++; }
      sort();
      await saveNow();
    } catch (e) { failed.push(`${file.name}: ${e.message}`); }
    waiting = waiting.filter((f) => f !== file);
    draw();
  }
  if (failed.length) status(failed.join('\n'), true);
  else status([added && `${added} added.`, known && `${known} already here, not added again.`].filter(Boolean).join(' '));
}
$('#files').onchange = (e) => { add([...e.target.files]); e.target.value = ''; };

// Files can be dropped anywhere on the page.
const hasFiles = (e) => site && e.dataTransfer?.types.includes('Files');
window.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); document.body.classList.add('dropping'); } });
window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
window.addEventListener('drop', (e) => {
  document.body.classList.remove('dropping');
  if (hasFiles(e)) { e.preventDefault(); add([...e.dataTransfer.files]); }
});

$('#order').onchange = (e) => { setOrder(e.target.value); sort(); draw(); save(); };
$('form').onsubmit = (e) => e.preventDefault();
$('form').oninput = (e) => { site[e.target.name] = e.target.value; showFonts(); save(); };

// Your name in every font, so you can compare them and click the one you like.
function drawFonts(fonts) {
  $('#fonts').append(...Object.entries(fonts).map(([font, { weight }]) => {
    const label = document.createElement('label');
    const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'nameFont', value: font, checked: font === site.nameFont });
    const name = Object.assign(document.createElement('b'), { ariaHidden: 'true' });
    name.style.cssText = `font-family: "${font}"; font-weight: ${weight}`;
    label.append(radio, name, font);
    return label;
  }));
  showFonts();
}
function showFonts() {
  for (const b of document.querySelectorAll('#fonts b')) {
    b.textContent = site.name || 'Your Name';
    b.style.color = site.color;
  }
  $('#sample').textContent = site.tagline;
  $('#sample').style.fontFamily = `"${site.textFont}"`;
}

$('#export').onclick = (e) => attempt(async () => {
  const b = e.target;
  b.disabled = true;
  try {
    await saveNow();
    status('Exporting…');
    await api('POST', 'export');
    status('');
    $('#exported').hidden = false;
  } finally { b.disabled = false; }
});

attempt(async () => {
  site = await api('GET', 'state');
  const fonts = await api('GET', 'fonts');
  $('[name=textFont]').append(...Object.keys(fonts).map((f) => new Option(f)));
  for (const input of $('form').querySelectorAll('[name]')) input.value = site[input.name];
  $('details').open = site.name === 'Your Name';
  drawFonts(fonts);
  setOrder(site.order);
  draw();
});
