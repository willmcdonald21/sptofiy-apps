// Developer check, in a real browser. At the same time it:
//  - presses every demo button once and confirms the label matches the top cover
//  - logs in to a pretend Spotify and plays three albums
//  - plays sound here with a pretend player, and stops it again
//  - presses every playback button, and adds a song to the queue
//  - checks keep awake, saved settings and reduced motion
//  - decorates the room, with test photos, and checks it is remembered
//  - brings up the control bar and its menus, and checks when they hide
//  - switches between rain, snow and the fireplace
//  - saves screenshots of a ready-made pile at each screen size
// Usage: node tools/screenshot.mjs 1920x1080 2560x1440
// Add the names of checks, such as controlBar, to run only those.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeServer } from '../server.mjs';
import { openBrowser, sleep } from './browser.mjs';

const covers640 = fileURLToPath(new URL('../public/covers/', import.meta.url));
const out = fileURLToPath(new URL('../screenshots/', import.meta.url));
mkdirSync(out, { recursive: true });
const sizes = process.argv.slice(2).filter((a) => /^\d+x\d+$/.test(a));
const only = process.argv.slice(2).filter((a) => !sizes.includes(a));
if (!sizes.length) sizes.push('1920x1080', '2560x1440', '3440x1440');

const server = makeServer();
await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });
const url = `http://127.0.0.1:${server.address().port}/?demo=1`;
const problems = [];

// Requests not answered yet, to explain a page that didn't load.
const waiting = new Set();
server.prependListener('request', (req, res) => { waiting.add(req.url); res.on('close', () => waiting.delete(req.url)); });

// The pretend internet outage and sleeping Spotify make the browser log these on purpose.
const expected = (entry) => (entry.url?.endsWith('/api/player') && entry.text.includes('502'))
  || (entry.url?.endsWith('/api/control/next') && entry.text.includes('404'))
  || entry.url?.endsWith('/favicon.ico'); // only asked for by the check's own blank page

async function run(size, scenario) {
  const [width, height] = size.split('x').map(Number);
  let onRequest = null;
  const browser = await openBrowser({
    width,
    height,
    onError: (text) => problems.push(`${size}: ${text}`),
    onEvent: (m) => {
      if (m.method === 'Fetch.requestPaused') onRequest?.(m.params);
      if (m.method === 'Runtime.exceptionThrown') problems.push(`${size}: ${m.params.exceptionDetails.exception?.description}`);
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !expected(m.params.entry)) problems.push(`${size}: ${m.params.entry.text} ${m.params.entry.url ?? ''}`);
    },
  });
  const { send, js } = browser;
  try {
    const click = (sel) => js(`document.querySelector('${sel}').click()`);
    const shot = async (name) => {
      const { result } = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(out, `${size}-${name}.png`), Buffer.from(result.data, 'base64'));
    };
    const quiet = () => js(`document.body.classList.add('quiet')`);
    const check = async (step, count) => {
      const s = await js(`(() => {
        const top = document.querySelector('#pile').lastElementChild;
        const label = document.querySelector('#label-art');
        return { count: document.querySelectorAll('.cover').length, top: top?.dataset.album,
          same: !!top && top.dataset.album === label.dataset.album && top.firstChild.src === label.src,
          order: [...document.querySelectorAll('.cover')].map(c => c.dataset.album.slice(5)).join(' < '),
          overflow: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight };
      })()`);
      const ok = s.same && s.count === count && !s.overflow;
      if (!ok) {
        const loaded = await js(`document.readyState + ', loaded ' + performance.getEntriesByType('resource').map((r) => r.name.split('/').pop() + ' ' + r.responseStatus).join(', ')`);
        problems.push(`${size} ${step}: ${JSON.stringify(s)}, expected ${count} covers. Page: ${loaded}. Unanswered: ${[...waiting].join(', ') || 'none'}`);
      }
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${size} ${step}: ${s.order}`);
      return s;
    };

    const until = async (condition) => {
      // The page may still be loading, so an error just means "not yet".
      const safe = `(() => { try { return Boolean(${condition}); } catch { return false; } })()`;
      for (let i = 0; i < 150; i++) { if (await js(safe)) return; await sleep(100); }
      problems.push(`${size}: timed out waiting for ${condition}`);
    };
    const seed = (count) => `localStorage.setItem('vinylroom.pile.demo', '${JSON.stringify(seededPile(count))}')`;

    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    // near the top, where the controls appear, unless told otherwise
    const move = (x, y = height * .15) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await scenario({ send, js, click, shot, quiet, check, until, seed, move, size, intercept: (fn) => { onRequest = fn; } });
  } finally {
    await browser.close();
  }
}

const names = ['paper-moons', 'orange-hours', 'greenhouse', 'slow-harbor', 'night-laundry', 'static-bloom'];
const seededPile = (count) => Array.from({ length: count }, (_, i) => ({
  id: `demo-${names[(i + 12 - count) % 6]}${i < count - 6 ? '-copy' : ''}`,
  name: 'Album', artist: 'Artist', image: `/covers/${names[(i + 12 - count) % 6]}.svg`, url: '',
  rot: [-6, 4, 8, -3, 6, -8, 2, -5, 7, -2, 5, -4][i], dx: [9, -12, 4, 14, -7, 2][i % 6], dy: [-6, 8, 3, -9, 5, 0][i % 6],
}));
const covers = (n) => `document.querySelectorAll('.cover').length === ${n}`;

async function buttons({ send, click, check, until }) {
  await send('Page.navigate', { url });
  await until(covers(1)); await check('first album', 1);
  await click('#demo-song');
  await until(`document.querySelector('#song').textContent === 'Tidewater'`); await check('next song', 1);
  await click('#demo-album'); await sleep(2500); await check('new album, still waiting', 1);
  await until(covers(2)); await check('new album', 2);
  for (let i = 3; i <= 6; i++) { await click('#demo-album'); await until(covers(i)); await check(`album ${i}`, i); }
}

async function moreButtons({ send, js, click, check, until, seed, move, size }) {
  await send('Page.navigate', { url }); await until(covers(1));
  await js(seed(6)); await send('Page.reload'); await sleep(300); await until(covers(6));
  const before = await check('before return', 6);
  await click('#demo-return');
  await until(`document.querySelector('#pile').lastElementChild.dataset.album !== '${before.top}'`);
  const returned = await check('return to an old album', 6);
  await send('Page.reload'); await sleep(300); await until(covers(6));
  const reloaded = await check('after refresh', 6);
  if (reloaded.order !== returned.order) problems.push(`${size}: refresh changed the pile`);
  const spin = `document.querySelector('#record').getAnimations()[0].playState`;
  if (await js(spin) !== 'running') problems.push(`${size}: record not spinning while playing`);
  await click('#demo-pause'); await sleep(2500);
  if (await js(spin) !== 'paused') problems.push(`${size}: record still spinning when paused`);
  await click('#demo-pause');
  await move(400); await sleep(2500); await move(420); await sleep(2500);
  if (await js(`document.body.classList.contains('quiet')`)) problems.push(`${size}: controls faded too early`);
  await sleep(1000);
  if (!await js(`document.body.classList.contains('quiet')`)) problems.push(`${size}: controls did not fade`);
  await click('#clear'); await sleep(300); await check('clear while playing', 1);
}

async function looks({ send, js, click, shot, quiet, check, until, seed, move }) {
  await send('Page.navigate', { url }); await until(covers(1));
  await js(seed(6)); await send('Page.reload'); await sleep(300); await until(covers(6)); await sleep(2200);
  await quiet(); await sleep(700); await check('pile of 6', 6); await shot('1-pile');
  await click('#demo-pause'); await sleep(3200); await shot('2-paused');
  await js(`document.body.classList.add('idle')`); await sleep(4300); await shot('3-idle');
  await js(seed(12)); await send('Page.reload'); await sleep(300); await until(covers(12)); await sleep(2200);
  await quiet(); await sleep(700); await check('full pile of 12', 12); await shot('4-full-pile');
  await click('[data-toggle=sideBySide]'); await click('[data-toggle=plainLabel]');
  await move(400); await sleep(800); await check('side by side', 12); await shot('5-side-by-side');
}

async function settingsAndMotion({ send, js, until, size }) {
  const fail = (text) => problems.push(`${size}: ${text}`);
  const press = (sel) => js(`document.querySelector('${sel}').click()`, true);
  await send('Page.navigate', { url }); await until(covers(1));
  // A hidden browser always refuses full screen, so this checks the friendly message.
  await press('#fullscreen'); await until(`document.querySelector('#message').textContent.includes('F11')`);
  await js(`{ const real = navigator.wakeLock.request.bind(navigator.wakeLock);
    navigator.wakeLock.request = async (t) => (window.testLock = await real(t)); }`);
  await press('[data-toggle=keepAwake]'); await until('window.testLock?.released === false');
  await press('[data-toggle=keepAwake]'); await until('window.testLock.released === true');
  await press('[data-toggle=sideBySide]'); await press('[data-toggle=showSong]');
  await js(`{ const lamp = document.querySelector('[data-range=lamp]'); lamp.value = 20; lamp.dispatchEvent(new Event('input')); }`);
  await send('Page.reload'); await sleep(300);
  await until(`document.body.classList.contains('side-by-side') && document.body.classList.contains('no-song')
    && document.querySelector('[data-range=lamp]').value === '20'
    && document.documentElement.style.getPropertyValue('--lamp') === '0.2'`);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  // The city is drawn once its lights have loaded, and must then stay still.
  await until(`document.querySelector('#view').getContext('2d').getImageData(0, 0, 672, 262).data.some(Boolean)`);
  await sleep(500);
  const moving = await js(`document.getAnimations().filter((a) => a.playState === 'running').length`);
  const picture = `document.querySelector('#view').toDataURL()`;
  const before = await js(picture); await sleep(300);
  if (moving || before !== await js(picture)) fail('something still moves with reduced motion on');
  console.log(`done ${size} keep awake, saved settings, reduced motion`);
}

// Helpers shared by the decorating checks.
function decorator({ js, click, until, seed, send, shot, check, size }) {
  const room = `document.querySelector('#lamp-on').src`;
  const d = {
    room,
    fail: (text) => problems.push(`${size} decorate: ${text}`),
    open: async () => {
      await send('Page.navigate', { url }); await until(`${room}.endsWith('lamp-on.webp') && ${covers(1)}`);
      await js(seed(6)); await send('Page.reload'); await sleep(300); await until(`${room}.endsWith('lamp-on.webp')`);
    },
    pick: async (...names) => { for (const n of names) await click(`[data-choice=${n}]`); },
    // Run some choices, then wait for the painting that follows them.
    repaint: async (choices) => {
      const before = await js(room); const start = Date.now();
      await choices();
      for (let i = 0; i < 400 && await js(`${room} === ${JSON.stringify(before)}`); i++) await sleep(100);
      await until(`${room} !== ${JSON.stringify(before)} && !document.querySelector('#message').classList.contains('show')`);
      console.log(`done ${size} repainted in ${((Date.now() - start) / 1000).toFixed(1)}s`);
    },
    lamp: (value) => js(`{ const l = document.querySelector('[data-range=lamp]'); l.value = ${value}; l.dispatchEvent(new Event('input')); }`),
    look: async (name) => {
      await js(`document.body.classList.add('quiet')`); await sleep(1000);
      await check(`decorated ${name}`, 6); await shot(name);
    },
    // Pretend to choose a photo: sky, sun and hills.
    photo: (index, w, h) => js(`(async () => {
      const c = new OffscreenCanvas(${w}, ${h}), g = c.getContext('2d');
      g.fillStyle = '#7fb4d8'; g.fillRect(0, 0, ${w}, ${h}); g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(${w * .7}, ${h * .3}, ${Math.min(w, h) * .12}, 0, 7); g.fill();
      g.fillStyle = '#4f8a4c'; g.beginPath(); g.ellipse(${w * .3}, ${h}, ${w * .6}, ${h * .4}, 0, 0, 7); g.fill();
      const files = new DataTransfer(); files.items.add(new File([await c.convertToBlob()], 'photo.png', { type: 'image/png' }));
      const input = document.querySelectorAll('#decor input')[${index}]; input.files = files.files; input.dispatchEvent(new Event('change'));
    })()`),
    photoReady: (index) => until(`document.querySelectorAll('#decor input')[${index}].parentElement.querySelector('button').textContent === 'Change photo'`),
    pressed: (name) => js(`document.querySelector('[data-choice=${name}]').ariaPressed === 'true'`),
  };
  return d;
}

// The three right walls with a wide and a tall photo, a refresh, and Reset.
async function decorateWall(tools) {
  const { send, js, click, until, shot, move } = tools;
  const d = decorator(tools);
  await d.open();
  if (!await d.pressed('right-both')) d.fail('the room does not start with both');
  await click('#decorate');
  await d.repaint(async () => { await d.photo(0, 1200, 800); await d.photoReady(0); await d.photo(1, 700, 1000); await d.photoReady(1); });
  await until("document.querySelectorAll('#decor .photo canvas').length === 2 && [...document.querySelectorAll('#decor .wall img')].every((i) => i.complete && i.naturalWidth)");
  await move(300); await sleep(700); await shot('8-panel');
  await click('#decorate'); await d.look('9-both-photos');
  await d.repaint(() => d.pick('right-bookshelf')); await d.look('10-bookshelf-only');
  if (!await js(`[...document.querySelectorAll('#decor input')].every((i) => i.parentElement.querySelector('button').disabled)`)) d.fail('photo buttons still work without frames');
  await d.repaint(() => d.pick('right-pictures')); await d.look('11-pictures-only');
  const before = await js(d.room);
  await send('Page.reload'); await sleep(300); await until(`${d.room}.startsWith('data:')`);
  if (await js(d.room) !== before || !await d.pressed('right-pictures')) d.fail('the room was not remembered');
  await js(`[...document.querySelectorAll('#decor button')].find((b) => b.textContent === 'Reset room').click()`);
  await until(`${d.room}.endsWith('lamp-on.webp')`);
  if (!await d.pressed('right-both') || await js(`[...document.querySelectorAll('#decor input')].some((i) => i.parentElement.querySelector('button').textContent === 'Change photo')`)) d.fail('Reset did not restore the room');
}

// Every colour once. Quick changes in a row: only the last may appear.
async function decorateColors(tools) {
  const { js, until, click } = tools;
  const d = decorator(tools);
  await d.open();
  await d.repaint(() => d.pick('wall-midnight', 'curtains-navy', 'wood-espresso', 'shade-dusk', 'mug-plum')); await d.look('12-midnight');
  await js(`window.rooms = 0; new MutationObserver(() => { window.rooms++; }).observe(document.querySelector('#lamp-on'), { attributes: true, attributeFilter: ['src'] })`);
  await d.repaint(async () => { await d.pick('wall-mocha', 'wood-cherry'); await sleep(700); await d.pick('wall-terracotta', 'curtains-linen', 'wood-honey', 'shade-rust', 'mug-sage'); });
  await d.look('13-terracotta');
  if (await js('window.rooms') !== 1) d.fail('an unfinished choice appeared');
  await d.repaint(() => d.pick('wall-mocha', 'curtains-emerald', 'wood-cherry', 'shade-rose', 'mug-terracotta')); await d.look('14-mocha');
  await d.lamp(0); await d.look('15-mocha-lamp-off');
}
async function decorateForest(tools) {
  const d = decorator(tools);
  await d.open();
  await d.repaint(async () => { await d.pick('wall-forest', 'curtains-gold', 'wood-driftwood', 'shade-sage', 'mug-cream'); await d.photo(0, 700, 1000); await d.photoReady(0); await d.photo(1, 1200, 800); await d.photoReady(1); });
  await d.look('16-forest'); await d.lamp(0); await d.look('17-forest-lamp-off');
}

// Rain, snow and the fireplace, each with its own slider.
async function backWall(tools) {
  const { send, js, click, until, shot, move } = tools;
  const d = decorator(tools);
  const picture = `document.querySelector('#view').toDataURL()`;
  const moves = async () => { const before = await js(picture); await sleep(300); return before !== await js(picture); };
  const sliders = () => js(`[...document.querySelectorAll('[data-for]')].filter((l) => getComputedStyle(l).display !== 'none').map((l) => l.textContent.trim()).join()`);
  const slide = (name, value) => js(`{ const l = document.querySelector('[data-range=${name}]'); l.value = ${value}; l.dispatchEvent(new Event('input')); }`);
  const expect = async (view, slider) => {
    await until(`document.body.dataset.view === '${view}'`);
    if (await sliders() !== slider) d.fail(`${view} shows the sliders ${await sliders()}`);
    if (!await moves()) d.fail(`${view} does not move`);
  };
  await d.open(); await expect('rain', 'Rain');
  await slide('rain', 0); await sleep(200); if (!await moves()) d.fail('the city stops when the rain does');
  await slide('rain', 60);
  await d.repaint(() => d.pick('view-snow')); await expect('snow', 'Snow'); await d.look('20-snow');
  await d.repaint(() => d.pick('view-fireplace')); await expect('fireplace', 'Fire'); await d.look('21-fireplace');
  if (!await js(`document.querySelector('[data-choice=curtains-navy]').disabled`)) d.fail('curtains can be chosen without a window');
  await click('#decorate'); await move(300); await sleep(700); await shot('22-back-wall-panel');
  await d.lamp(0); await click('#decorate'); await d.look('23-fireplace-lamp-off');
  await slide('fire', 0); await sleep(200); if (await moves()) d.fail('the fire still moves at zero');
  await slide('fire', 40); if (!await moves()) d.fail('the fire did not come back');
  // A room painted by an older version is painted again; one from this version is not.
  const store = (change) => js(`new Promise((ok) => { const open = indexedDB.open('vinylroom', 1); open.onsuccess = () => {
    const s = open.result.transaction('decor', 'readwrite').objectStore('decor'), get = s.get('painting');
    get.onsuccess = () => { const p = get.result; ${change}; s.put(p, 'painting').onsuccess = () => ok(true); }; }; })`);
  const now = await js(d.room);
  await send('Page.reload'); await sleep(300); await until(`${d.room}.startsWith('data:')`);
  if (await js(d.room) !== now) d.fail('the saved room was not used');
  await store('p.version--; p.on = p.off'); await send('Page.reload'); await sleep(300);
  await until(`${d.room}.startsWith('data:')`); await expect('fireplace', 'Fire');
  if (await js(`${d.room} === document.querySelector('#lamp-off').src`)) d.fail('an outdated room was not painted again');
  if (await js(`document.querySelector('[data-range=fire]').value + document.querySelector('[data-range=rain]').value`) !== '4060') d.fail('the sliders were not remembered separately');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); await sleep(500);
  const light = "[...document.querySelectorAll('#firelight > *')].map((e) => e.style.opacity).join()";
  const before = await js(light); if (await moves() || before !== await js(light)) d.fail('the fire moves with reduced motion on');
  await send('Emulation.setEmulatedMedia', { features: [] });
  await js(`[...document.querySelectorAll('#decor button')].find((b) => b.textContent === 'Reset room').click()`); await expect('rain', 'Rain');
}

// When the bar shows and hides, the menus, and how everything fits.
async function controlBar(tools) {
  const { send, js, click, shot, until, seed, move, size } = tools;
  const fail = (text) => problems.push(`${size} bar: ${text}`);
  const shown = (sel) => js(`(() => { const s = getComputedStyle(document.querySelector('${sel}')); return s.display !== 'none' && s.visibility === 'visible' && s.opacity > .4; })()`);
  const expect = async (sel, wanted, when) => { if (await shown(sel) !== wanted) fail(`${sel} should ${wanted ? '' : 'not '}show ${when}`); };
  const [, height] = size.split('x').map(Number);
  // Watch from the first moment: on a busy computer the bar may have faded again before a look afterwards.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.barTime = 0; { let from = 0; const look = () => { const b = document.querySelector('#controls'); if (b?.offsetWidth) { from ||= performance.now(); if (getComputedStyle(b).visibility === 'visible') window.barTime = performance.now() - from; } if (window.barTime < 2500) requestAnimationFrame(look); }; look(); }` });
  await send('Page.navigate', { url }); await until(covers(1)); await until('window.barTime >= 2500');
  await js(seed(6)); await until(`document.body.classList.contains('quiet') && document.body.classList.contains('still')`); await sleep(500);
  await expect('#controls', false, 'after a while'); await expect('#handle', false, 'while the mouse rests');
  await move(500, height * .7); await sleep(500);
  await expect('#controls', false, 'with the mouse low'); await expect('#handle', true, 'while the mouse moves');
  if (await js(`getComputedStyle(document.body).cursor`) === 'none') fail('the pointer is hidden while moving');
  await shot('24-handle');
  await move(520); await sleep(500); await expect('#controls', true, 'near the top'); await expect('#handle', false, 'beside the bar'); await shot('25-bar');
  await until(`document.body.classList.contains('quiet')`); await click('#handle'); await sleep(500); await expect('#controls', true, 'after clicking the handle');
  // resting on the bar keeps it there
  const at = await js(`(() => { const r = document.querySelector('#gear').getBoundingClientRect(); return [r.x + 20, r.y + 20]; })()`);
  await move(...at); await sleep(3600); await expect('#controls', true, 'under the mouse');
  const press = async (x, y) => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); };
  await press(...at); await sleep(500); await expect('#settings', true, 'after clicking the gear'); await shot('26-settings');
  await click('#decorate'); await sleep(400); await expect('#settings', false, 'behind Decorate'); await expect('#decor', true, 'from Settings');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape' }); await sleep(300); await expect('#decor', false, 'after Esc');
  await click('#gear'); await press(500, height * .7); await sleep(300); await expect('#settings', false, 'after clicking the room');
  // names and sizes of everything that can be clicked
  await click('#gear');
  const poor = await js(`[...document.querySelectorAll('#controls button, #settings button')].filter((b) => b.offsetParent).filter((b) => b.offsetHeight < 40 || b.offsetWidth < 40 || !(b.ariaLabel || b.textContent.trim())).map((b) => b.id || b.textContent).join()`);
  if (poor) fail(`too small or unnamed: ${poor}`);
  for (const width of [900, 620, 420]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
    for (const open of ['#gear', '#decorate']) {
      if (!await js(`document.querySelector('${open}').ariaPressed === 'true'`)) await click(open);
      await sleep(200);
      const outside = await js(`[...document.querySelectorAll('#controls, .panel')].filter((p) => p.offsetParent || p.offsetWidth).some((p) => { const r = p.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight; }) || document.documentElement.scrollWidth > innerWidth`);
      if (outside) fail(`${open} does not fit at ${width} wide`);
    }
  }
  console.log(`done ${size} control bar`);
}

// Everything addressed to Spotify is answered here; nothing leaves this computer.
const pretendSong = (n, title) => {
    const id = names[n];
    return { is_playing: true, currently_playing_type: 'track', progress_ms: 0, item: {
      type: 'track', name: title, duration_ms: 200000, artists: [{ name: 'Test Artist' }],
      external_urls: { spotify: `https://open.spotify.com/track/${id}` },
      album: { id: `test-${id}`, name: id, artists: [{ name: 'Test Artist' }],
        images: [{ url: `https://i.scdn.co/image/${id}`, width: 640 }],
        external_urls: { spotify: `https://open.spotify.com/album/${id}` } } } };
  };

// Answers for accounts.spotify.com and the artwork server.
async function pretendWeb({ send, intercept }) {
  const base64 = (text) => Buffer.from(text).toString('base64');
  intercept(({ requestId, request }) => {
    const to = new URL(request.url);
    const answer = (responseCode, headers, body = '') => send('Fetch.fulfillRequest', { requestId, responseCode,
      responseHeaders: Object.entries(headers).map(([name, value]) => ({ name, value })), body: base64(body) });
    if (to.pathname === '/authorize') {
      answer(302, { Location: `${to.searchParams.get('redirect_uri')}?code=abc&state=${to.searchParams.get('state')}` });
    } else if (to.pathname === '/api/token') {
      answer(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
        '{"access_token":"pretend","refresh_token":"pretend2","expires_in":3600}');
    } else if (to.hostname === 'sdk.scdn.co') {
      // A pretend player that does what the real one promises, without any music.
      answer(200, { 'Content-Type': 'text/javascript' }, `window.players = [];
        window.Spotify = { Player: class { constructor(o) { this.name = o.name; this.on = {}; this.o = o; players.push(this); }
          addListener(e, f) { this.on[e] = f; } activateElement() { this.active = navigator.userActivation.hasBeenActive; } disconnect() { this.closed = true; }
          async connect() { this.o.getOAuthToken((t) => { this.token = t; this.on.ready({ device_id: 'pretenddevice12345' }); }); return true; } } };
        window.onSpotifyWebPlaybackSDKReady();`);
    } else {
      answer(200, { 'Content-Type': 'image/svg+xml' }, readFileSync(join(covers640, `${to.pathname.split('/').pop()}.svg`), 'utf8'));
    }
  });
  await send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
}

async function pretendSpotify(tools) {
  const { send, js, click, shot, quiet, check, until } = tools;
  const song = pretendSong;
  let playing = null;
  const own = makeServer({
    clientId: async () => 'pretendclientid12345',
    spotify: async () => (playing instanceof Error ? Promise.reject(playing)
      : playing ? new Response(JSON.stringify(playing)) : new Response(null, { status: 204 })),
  });
  await new Promise((ok) => { own.listen(0, '127.0.0.1', ok); });
  const home = `http://127.0.0.1:${own.address().port}/`;
  await pretendWeb(tools);
  const message = `document.querySelector('#message').textContent`;
  try {
    playing = song(0, 'First song');
    await send('Page.navigate', { url: home });
    await until(`${message}.startsWith('Welcome')`);
    await sleep(4000); if (await js(`document.body.classList.contains('quiet')`)) problems.push('Connect Spotify faded away before connecting');
    await click('#connect');
    await until(covers(1)); await check('Spotify: first album', 1);
    if (await js('location.pathname + location.search') !== '/') problems.push('login code left in the address');
    playing = song(1, 'Second song');
    await until(covers(2)); await check('Spotify: second album', 2);
    playing = song(2, 'A Rather Long Song Title That Keeps Going On and On Forever');
    await until(covers(3)); await check('Spotify: third album', 3);
    const shown = await js(`(() => { const t = document.querySelector('#pile').lastElementChild, l = document.querySelector('#spotify-logo');
      return { href: t.href, loaded: t.firstChild.naturalWidth > 0 && document.querySelector('#label-art').naturalWidth > 0,
        logo: l.getBoundingClientRect().width, song: document.querySelector('#song').href }; })()`);
    if (!shown.href.endsWith('/album/greenhouse') || !shown.song.endsWith('/track/greenhouse')) problems.push(`wrong links: ${JSON.stringify(shown)}`);
    if (!shown.loaded || shown.logo < 70) problems.push(`artwork or logo: ${JSON.stringify(shown)}`);
    await sleep(4000); await quiet(); await sleep(700); await shot('6-spotify');
    playing = new Error('offline');
    await until(`${message}.startsWith("Can't reach")`); await check('Spotify: internet lost', 3); await sleep(600); await shot('7-offline');
    await click('#disconnect'); await sleep(300);
    if (await js(`localStorage.getItem('vinylroom.tokens')`) !== null) problems.push('login kept after disconnecting');
  } finally {
    own.closeAllConnections();
    own.close();
  }
}

// The playback buttons, "Up next", search, and asking for permission.
async function playbackControls(tools) {
  const { send, js, click, shot, until, size } = tools;
  const fail = (text) => problems.push(`${size} controls: ${text}`);
  let n = 0;
  let playing = true;
  let asleep = false;
  const sent = [];
  const queue = [3, 4].map((i) => pretendSong(i, `Waiting song ${i}`).item);
  const own = makeServer({
    clientId: async () => 'pretendclientid12345',
    spotify: async (address, { method }) => {
      const { pathname, searchParams } = new URL(address);
      const what = pathname.replace('/v1', '').replace('/me/player', '');
      const json = (body) => new Response(JSON.stringify(body));
      if (what === '') return json({ ...pretendSong(n, `Song ${n}`), is_playing: playing });
      if (what === '/queue' && method === 'GET') return json({ queue });
      if (what === '/search') return json({ tracks: { items: [{ ...pretendSong(5, `Found ${searchParams.get('q')}`).item, uri: 'spotify:track:4iV5W9uYEdYUVa79Axb7Rh' }] } });
      if (asleep) return new Response('{"error":{"status":404,"reason":"NO_ACTIVE_DEVICE"}}', { status: 404 });
      sent.push(`${method} ${what}`);
      if (what === '/pause') playing = false;
      if (what === '/play') playing = true;
      if (what === '/next') n++;
      if (what === '/previous') n--;
      if (what === '/queue') queue.unshift(pretendSong(5, 'Found harbor').item);
      return new Response(null, { status: 204 });
    },
  });
  await new Promise((ok) => { own.listen(0, '127.0.0.1', ok); });
  const home = `http://127.0.0.1:${own.address().port}/`;
  await pretendWeb(tools);
  const title = (text) => until(`document.querySelector('#song').textContent === '${text}'`);
  const hidden = (sel) => js(`getComputedStyle(document.querySelector('${sel}')).display === 'none'`);
  const spinning = (state) => until(`document.querySelector('#record').getAnimations()[0].playState === '${state}'`);
  try {
    // A login from before these buttons existed must keep working, and offer the new permission.
    await send('Page.navigate', { url: `${home}icon.svg` }); await sleep(500);
    await js(`localStorage.setItem('vinylroom.tokens', JSON.stringify({ access: 'old', refresh: 'old', expiresAt: Date.now() + 3600000 }))`);
    await send('Page.navigate', { url: home }); await title('Song 0');
    if (await hidden('#allow') || !await hidden('#next')) fail('an older login should offer Allow playback controls');
    await click('#allow'); await until(`!document.querySelector('#next').hidden && document.querySelector('#allow').hidden`);
    await title('Song 0'); await spinning('running');
    await click('#play'); await until(`document.querySelector('#play').textContent === 'Play'`); await spinning('paused');
    await click('#play'); await until(`document.querySelector('#play').textContent === 'Pause'`); await spinning('running');
    await click('#next'); await title('Song 1');
    await click('#previous'); await title('Song 0');
    await click('#upnext'); await until(`document.querySelectorAll('#queue-list a').length === 2`);
    await js(`document.querySelector('#search-text').value = 'harbor'`);
    await js(`document.querySelector('#search').requestSubmit()`);
    await until(`document.querySelector('#results a')?.textContent === 'Found harbor'`);
    await click('#results button'); await until(`document.querySelector('#queue-list a').textContent === 'Found harbor'`);
    await tools.move(300); await sleep(700); await shot('18-up-next');
    const overlap = await js(`(() => { const p = document.querySelector('#queue').getBoundingClientRect(); return p.bottom > innerHeight || p.right > innerWidth; })()`);
    if (overlap) fail('the queue panel does not fit');
    await click('#decorate'); if (!await hidden('#queue') || await hidden('#decor')) fail('only one panel should be open');
    await click('#upnext'); if (await hidden('#queue') || !await hidden('#decor')) fail('only one panel should be open');
    asleep = true; await click('#next'); await until(`document.querySelector('#message').textContent.startsWith('Spotify is asleep')`);
    const wanted = 'PUT /pause, PUT /play, POST /next, POST /previous, POST /queue';
    if (sent.join(', ') !== wanted) fail(`sent ${sent.join(', ')}`);
    await click('#disconnect'); await until(`document.querySelector('#remote').hidden`);
    if (!await hidden('#queue')) fail('the queue stayed open after disconnecting');
    console.log(`done ${size} playback buttons, up next, search, permission`);
  } finally {
    own.closeAllConnections();
    own.close();
  }
}

// "Play sound here", with a pretend Spotify player.
async function soundHere(tools) {
  const { send, js, click, shot, until, size, move } = tools;
  const fail = (text) => problems.push(`${size} sound: ${text}`);
  const sent = [];
  const own = makeServer({
    clientId: async () => 'pretendclientid12345',
    spotify: async (address, { method, body }) => {
      if (method === 'GET') return new Response(JSON.stringify(pretendSong(0, 'Song 0')));
      sent.push(`${method} ${new URL(address).pathname} ${body}`);
      return new Response(null, { status: 204 });
    },
  });
  await new Promise((ok) => { own.listen(0, '127.0.0.1', ok); });
  const home = `http://127.0.0.1:${own.address().port}/`;
  await pretendWeb(tools);
  const label = (text) => until(`document.querySelector('#sound').textContent === '${text}' && !document.querySelector('#sound').hidden`);
  try {
    // A login from the normal version keeps its buttons, and offers sound as an extra.
    await send('Page.navigate', { url: `${home}icon.svg` }); await sleep(500);
    await js(`localStorage.setItem('vinylroom.tokens', JSON.stringify({ access: 'old', refresh: 'old', expiresAt: Date.now() + 3600000, scope: 'user-read-playback-state user-modify-playback-state' }))`);
    await send('Page.navigate', { url: home }); await label('Allow sound here');
    if (await js(`document.querySelector('#next').hidden`)) fail('the normal buttons are missing');
    await click('#sound'); await label('Play sound here');
    if (await js(`'Spotify' in window || !!document.querySelector('script[src*=scdn]')`)) fail('the player was loaded before the click');
    await js(`document.querySelector('#sound').click()`, true); await label('Stop sound here');
    await until(`document.querySelector('#message').textContent.startsWith('Sound now plays')`);
    if (sent.join() !== 'PUT /v1/me/player {"device_ids":["pretenddevice12345"]}') fail(`sent ${sent.join()}`);
    if (!await js(`players.length === 1 && players[0].token === 'pretend' && players[0].active`)) fail('the player was not started properly');
    await move(300); await sleep(700); await shot('19-sound-here');
    await click('#sound'); await label('Play sound here');
    await click('#sound'); await label('Stop sound here');
    if (!await js('players.length === 2 && players[0].closed && !players[1].closed')) fail('stopping or restarting left a player behind');
    await click('#disconnect'); await until(`players[1].closed && document.querySelector('#remote').hidden`);
    console.log(`done ${size} sound here`);
  } finally {
    own.closeAllConnections();
    own.close();
  }
}

// Repainting keeps the processor busy, so it waits until the checks that depend on timing are done.
const together = (list) => Promise.allSettled(list.filter(([, scenario]) => !only.length || only.includes(scenario.name)).map(([size, scenario]) => run(size, scenario)));
const results = [
  ...await together([['1920x1080', buttons], ['1920x1080', moreButtons], ['2560x1440', pretendSpotify], ['1920x1080', playbackControls], ['1920x1080', soundHere], ['1920x1080', settingsAndMotion], ['1920x1080', controlBar]]),
  // apart from the timed checks above, which a busy computer upsets
  ...await together(sizes.map((s) => [s, looks])),
  ...await together([['2560x1440', decorateWall], ['2560x1440', decorateColors], ['1920x1080', decorateForest], ['3440x1440', backWall]]),
];
for (const r of results) if (r.status === 'rejected') problems.push(String(r.reason));
server.close();
console.log(problems.length ? `\nPROBLEMS\n${problems.join('\n')}` : '\nAll checks passed');
process.exitCode = problems.length ? 1 : 0;
