// The Decorate panel: colours, the back and right walls, and your own pictures.
// Choices, photos and the finished paintings stay in this browser.

import { BACK_WALL, CHOICES, PAINT_VERSION, RIGHT_WALL, STANDARD } from './paint.js';

const PHOTO_PX = 640; // plenty for a frame on the wall, and quick to load
const SCALE = 1.6;    // one painted pixel per screen pixel at 2560x1440
const LINES = { wall: 'Walls', curtains: 'Curtains', wood: 'Wood', shade: 'Lampshade', mug: 'Mug' };
const FRAMES = ['Big picture', 'Small picture'];

/** Keep only choices that exist; anything else becomes the standard one. */
export function cleanDecor(saved) {
  const decor = { ...STANDARD, photos: [null, null] };
  for (const part of Object.keys(CHOICES)) {
    if (Object.hasOwn(CHOICES[part], saved?.[part] ?? '')) decor[part] = saved[part];
  }
  if (Object.hasOwn(RIGHT_WALL, saved?.rightWall ?? '')) decor.rightWall = saved.rightWall;
  if (Object.hasOwn(BACK_WALL, saved?.view ?? '')) decor.view = saved.view;
  if (Array.isArray(saved?.photos)) decor.photos = [0, 1].map((i) => (saved.photos[i] instanceof Blob ? saved.photos[i] : null));
  return decor;
}

export function isStandard(decor) {
  return Object.keys(STANDARD).every((k) => decor[k] === STANDARD[k]) && !decor.photos.some(Boolean);
}

// A very small store that, unlike localStorage, has room for pictures.
function openStore() {
  const ready = new Promise((ok, fail) => {
    const req = indexedDB.open('vinylroom', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('decor');
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
  const run = async (mode, act) => {
    const db = await ready;
    return new Promise((ok, fail) => {
      const tx = db.transaction('decor', mode);
      const req = act(tx.objectStore('decor'));
      tx.oncomplete = () => ok(req.result);
      tx.onerror = tx.onabort = () => fail(tx.error);
    });
  };
  return {
    get: (key) => run('readonly', (s) => s.get(key)).catch(() => null),
    set: (key, value) => run('readwrite', (s) => s.put(value, key)).catch(() => {}),
  };
}

function paintInBackground(job) {
  const worker = new Worker('/js/paint-worker.js', { type: 'module' });
  const done = new Promise((ok, fail) => {
    worker.onmessage = ({ data }) => ok(data);
    worker.onerror = (e) => fail(new Error(e.message));
  }).finally(() => worker.terminate());
  worker.postMessage(job);
  return { done, cancel: () => worker.terminate() };
}

export async function createDecor({ say, problem, onView, panels, doc = document }) {
  const $ = (id) => doc.getElementById(id);
  const store = openStore();
  const panel = $('decor');
  let version = 0;
  let jobs = [];

  async function show(off, on, view) {
    // Load both first, so the lamp-on and lamp-off rooms change together.
    const ready = async (src) => { const img = new Image(); img.src = src; await img.decode(); };
    await Promise.all([ready(off), ready(on)]);
    return () => { $('lamp-off').src = off; $('lamp-on').src = on; onView(view); };
  }

  // Paint the room as chosen now. If another choice follows, only the last counts.
  async function repaint(announce = true) {
    const mine = ++version;
    jobs.forEach((j) => j.cancel());
    jobs = [];
    try {
      let off = '/room/lamp-off.webp';
      let on = '/room/lamp-on.webp';
      if (!isStandard(decor)) {
        if (announce) problem('Repainting the room…');
        const photos = await Promise.all(decor.photos.map((p) => (p ? createImageBitmap(p) : null)));
        if (mine !== version) return;
        const { photos: _, ...choices } = decor;
        jobs = [false, true].map((lit) => paintInBackground({ scale: SCALE, lit, decor: choices, photos }));
        [off, on] = await Promise.all(jobs.map((j) => j.done));
      }
      const swap = await show(off, on, decor.view);
      if (mine !== version) return;
      swap();
      store.set('painting', isStandard(decor) ? null : { version: PAINT_VERSION, off, on });
      if (announce) problem(null);
    } catch {
      if (mine !== version) return;
      problem(null);
      say("The room couldn't be repainted. Please try again.");
    }
  }

  function change(part, value) {
    if (decor[part] === value) return;
    decor[part] = value;
    save();
  }
  function save() {
    // Mark the old painting as out of date before anything else can go wrong.
    store.set('painting', null);
    store.set('choices', decor);
    refresh();
    repaint();
  }

  async function choosePhoto(index, file) {
    try {
      const full = await createImageBitmap(file); // also turns sideways phone photos upright
      const k = Math.min(1, PHOTO_PX / Math.min(full.width, full.height));
      const small = new OffscreenCanvas(Math.max(1, Math.round(full.width * k)), Math.max(1, Math.round(full.height * k)));
      const g = small.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.fillStyle = '#efe4d2'; // behind see-through pictures
      g.fillRect(0, 0, small.width, small.height);
      g.drawImage(full, 0, 0, small.width, small.height);
      full.close();
      const photos = [...decor.photos];
      photos[index] = await small.convertToBlob({ type: 'image/jpeg', quality: .92 });
      change('photos', photos);
    } catch {
      say("That picture couldn't be opened. Please choose a JPG, PNG or WebP file.");
    }
  }

  // ---------- the panel ----------
  const make = (tag, props = {}, ...children) => {
    const el = Object.assign(doc.createElement(tag), props);
    el.append(...children);
    return el;
  };
  const updates = [];
  const refresh = () => updates.forEach((fn) => fn());

  function colorLine(part) {
    const line = make('div', { className: 'line' }, make('span', { textContent: LINES[part] }));
    for (const [key, { name, swatch }] of Object.entries(CHOICES[part])) {
      const button = make('button', { className: 'swatch', title: name, ariaLabel: `${LINES[part]}: ${name}`, onclick: () => change(part, key) });
      button.style.setProperty('--swatch', swatch);
      button.dataset.choice = `${part}-${key}`;
      updates.push(() => {
        button.ariaPressed = String(decor[part] === key);
        button.disabled = part === 'curtains' && decor.view === 'fireplace'; // no window, no curtains
      });
      line.append(button);
    }
    return line;
  }
  function photoLine(index) {
    const input = make('input', { type: 'file', accept: 'image/*', hidden: true });
    input.onchange = () => { if (input.files[0]) choosePhoto(index, input.files[0]); input.value = ''; };
    const name = FRAMES[index].toLowerCase();
    const choose = make('button', { title: 'Choose a photo from your computer', onclick: () => input.click() });
    const remove = make('button', { textContent: 'Remove', ariaLabel: `Remove ${name}`, onclick: () => {
      change('photos', decor.photos.map((p, i) => (i === index ? null : p)));
    } });
    updates.push(() => {
      // No frames to fill with only the bookshelf; the photos are kept for later.
      choose.disabled = remove.disabled = decor.rightWall === 'bookshelf';
      remove.hidden = !decor.photos[index];
      choose.textContent = decor.photos[index] ? 'Change photo' : 'Choose photo';
      choose.ariaLabel = `${choose.textContent}, ${name}`;
    });
    return make('div', { className: 'line' }, make('span', { textContent: FRAMES[index] }), choose, remove, input);
  }
  function wordLine(title, part, prefix, options) {
    const line = make('div', { className: 'line' }, make('span', { textContent: title }));
    for (const [key, name] of Object.entries(options)) {
      const button = make('button', { textContent: name, onclick: () => change(part, key) });
      button.dataset.choice = `${prefix}-${key}`;
      updates.push(() => { button.ariaPressed = String(decor[part] === key); });
      line.append(button);
    }
    return line;
  }
  const reset = make('button', { textContent: 'Reset room', onclick: () => { decor = cleanDecor(null); save(); } });
  updates.push(() => { reset.disabled = isStandard(decor); });

  // Two columns: colours on the left, furnishings on the right.
  const right = [wordLine('Back wall', 'view', 'view', BACK_WALL), wordLine('Right wall', 'rightWall', 'right', RIGHT_WALL), photoLine(0), photoLine(1), make('div', { className: 'line' }, make('span'), reset)];
  Object.keys(CHOICES).forEach((part, i) => panel.append(colorLine(part), right[i] ?? ''));
  panels.add('decorate', $('decorate'), panel);

  // ---------- start ----------
  let decor = cleanDecor(await store.get('choices'));
  refresh();
  const saved = isStandard(decor) ? null : await store.get('painting');
  if (saved?.version === PAINT_VERSION && saved.off && saved.on) {
    try { (await show(saved.off, saved.on, decor.view))(); return; } catch { /* damaged: paint it again */ }
  }
  if (!isStandard(decor)) { $('lamp-off').src = '/room/lamp-off.webp'; $('lamp-on').src = '/room/lamp-on.webp'; onView(STANDARD.view); }
  repaint(!isStandard(decor));
}
