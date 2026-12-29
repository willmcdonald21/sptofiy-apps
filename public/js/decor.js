// The Decorate panel: colours, the back and right walls, and your own pictures.
// Choices, photos and the finished paintings stay in this browser.

import { BACK_WALL, CHOICES, PAINT_VERSION, RIGHT_WALL, STANDARD } from './paint.js';

const PHOTO_PX = 640; // plenty for a frame on the wall, and quick to load
const SCALE = 1.6;    // one painted pixel per screen pixel at 2560x1440
const LINES = { wall: 'Walls', curtains: 'Curtains', wood: 'Wood', shade: 'Lampshade', mug: 'Mug' };
const FRAMES = ['Big picture', 'Small picture'];
const FURNITURE = { both: 'both', pictures: 'frames', bookshelf: 'books' }; // drawings in index.html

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

  // The drawings are symbols in index.html, named d-something.
  function drawing(name) {
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = doc.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#d-${name}`);
    svg.append(use);
    svg.ariaHidden = 'true';
    return svg;
  }

  // Five small things on a shelf: paint tins, curtains, planks, lamps or mugs.
  function shelf(part) {
    const chosen = make('small');
    const things = make('div', { className: 'things' });
    updates.push(() => { chosen.textContent = CHOICES[part][decor[part]].name; });
    for (const [key, { name, swatch }] of Object.entries(CHOICES[part])) {
      const button = make('button', { className: 'thing', title: name, ariaLabel: `${LINES[part]}: ${name}`, onclick: () => change(part, key) }, drawing(part));
      button.style.setProperty('--swatch', swatch);
      button.dataset.choice = `${part}-${key}`;
      updates.push(() => {
        button.ariaPressed = String(decor[part] === key);
        button.disabled = part === 'curtains' && decor.view === 'fireplace'; // no window, no curtains
      });
      things.append(button);
    }
    return make('div', { className: 'shelf' }, make('span', { textContent: LINES[part] }, chosen), things);
  }
  // Walls to choose from, each shown as a small picture of itself.
  function walls(title, part, prefix, options, picture) {
    const line = make('div', { className: 'walls' }, make('span', { textContent: title }));
    for (const [key, name] of Object.entries(options)) {
      const button = make('button', { className: 'wall', onclick: () => change(part, key) }, make('i', {}, picture(key)), name);
      button.dataset.choice = `${prefix}-${key}`;
      updates.push(() => { button.ariaPressed = String(decor[part] === key); });
      line.append(button);
    }
    return line;
  }
  function photoFrame(index) {
    const input = make('input', { type: 'file', accept: 'image/*', hidden: true });
    input.onchange = () => { if (input.files[0]) choosePhoto(index, input.files[0]); input.value = ''; };
    const name = FRAMES[index].toLowerCase();
    const inside = make('i');
    const words = make('b');
    const choose = make('button', { className: 'photo', title: 'Choose a photo from your computer', onclick: () => input.click() }, inside, words);
    const remove = make('button', { className: 'remove', textContent: 'Remove', ariaLabel: `Remove ${name}`, onclick: () => {
      change('photos', decor.photos.map((p, i) => (i === index ? null : p)));
    } });
    let shown;
    async function fill(photo) {
      if (photo === shown) return;
      shown = photo;
      if (!photo) { inside.replaceChildren(drawing(`art${index}`)); return; }
      const image = await createImageBitmap(photo).catch(() => null); // a damaged photo leaves the frame as it was
      if (!image) return;
      if (photo === shown) {
        // small enough to be sharp in its frame, and no more
        const k = 120 / Math.min(image.width, image.height);
        const canvas = make('canvas', { width: Math.round(image.width * k), height: Math.round(image.height * k) });
        const g = canvas.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(image, 0, 0, canvas.width, canvas.height);
        inside.replaceChildren(canvas);
      }
      image.close();
    }
    updates.push(() => {
      // No frames to fill with only the bookshelf; the photos are kept for later.
      choose.disabled = remove.disabled = decor.rightWall === 'bookshelf';
      remove.hidden = !decor.photos[index];
      words.textContent = decor.photos[index] ? 'Change photo' : 'Choose photo';
      choose.ariaLabel = `${words.textContent}, ${name}`;
      fill(decor.photos[index]);
    });
    return make('div', { className: 'frame' }, choose, remove, input);
  }
  const reset = make('button', { className: 'reset', textContent: 'Reset room', onclick: () => { decor = cleanDecor(null); save(); } });
  updates.push(() => { reset.disabled = isStandard(decor); });

  // Colours on shelves to the left; walls and pictures to the right.
  const scene = (key) => make('img', { src: `/scenes/small-${key}.webp`, alt: '', loading: 'lazy' });
  updates.push(() => panel.style.setProperty('--wood', CHOICES.wood[decor.wood].swatch));
  panel.append(
    make('div', { className: 'shelves' }, ...Object.keys(CHOICES).map(shelf)),
    make('div', { className: 'hung' },
      walls('Back wall', 'view', 'view', BACK_WALL, scene),
      walls('Right wall', 'rightWall', 'right', RIGHT_WALL, (key) => drawing(FURNITURE[key])),
      make('div', { className: 'walls' }, make('span', { textContent: 'Pictures' }), photoFrame(0), photoFrame(1)),
      reset),
  );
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
