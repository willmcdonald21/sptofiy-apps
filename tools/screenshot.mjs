// Developer check, in a real browser. At the same time it:
//  - presses every demo button once and confirms the label matches the top cover
//  - logs in to a pretend Spotify and plays three albums
//  - checks keep awake, saved settings and reduced motion
//  - saves screenshots of a ready-made pile at each screen size
// Usage: node tools/screenshot.mjs 1920x1080 2560x1440

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeServer } from '../server.mjs';
import { openBrowser, sleep } from './browser.mjs';

const covers640 = fileURLToPath(new URL('../public/covers/', import.meta.url));
const out = fileURLToPath(new URL('../screenshots/', import.meta.url));
mkdirSync(out, { recursive: true });
const sizes = process.argv.slice(2);
if (!sizes.length) sizes.push('1920x1080', '2560x1440', '3440x1440');

const server = makeServer();
await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });
const url = `http://127.0.0.1:${server.address().port}/?demo=1`;
const problems = [];

// The pretend internet outage makes the browser log this one on purpose.
const expected = (entry) => entry.url?.endsWith('/api/player') && entry.text.includes('502');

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
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !expected(m.params.entry)) problems.push(`${size}: ${m.params.entry.text}`);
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
      if (!ok) problems.push(`${size} ${step}: ${JSON.stringify(s)}, expected ${count} covers`);
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${size} ${step}: ${s.order}`);
      return s;
    };

    const until = async (condition) => {
      // The page may still be loading, so an error just means "not yet".
      const safe = `(() => { try { return Boolean(${condition}); } catch { return false; } })()`;
      for (let i = 0; i < 80; i++) { if (await js(safe)) return; await sleep(100); }
      problems.push(`${size}: timed out waiting for ${condition}`);
    };
    const seed = (count) => `localStorage.setItem('vinylroom.pile.demo', '${JSON.stringify(seededPile(count))}')`;

    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const move = (x) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: height / 2 });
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
  await send('Page.navigate', { url }); await sleep(800);
  await js(seed(6)); await send('Page.reload'); await sleep(1500);
  const before = await check('before return', 6);
  await click('#demo-return');
  await until(`document.querySelector('#pile').lastElementChild.dataset.album !== '${before.top}'`);
  const returned = await check('return to an old album', 6);
  await send('Page.reload'); await sleep(1500);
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

async function looks({ send, js, click, shot, quiet, check, seed, move }) {
  await send('Page.navigate', { url }); await sleep(800);
  await js(seed(6)); await send('Page.reload'); await sleep(2500);
  await quiet(); await sleep(700); await check('pile of 6', 6); await shot('1-pile');
  await click('#demo-pause'); await sleep(3200); await shot('2-paused');
  await js(`document.body.classList.add('idle')`); await sleep(4300); await shot('3-idle');
  await js(seed(12)); await send('Page.reload'); await sleep(2500);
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
  await sleep(500);
  const moving = await js(`document.getAnimations().filter((a) => a.playState === 'running').length`);
  const picture = `document.querySelector('#rain').toDataURL()`;
  const before = await js(picture); await sleep(300);
  if (moving || before !== await js(picture)) fail('something still moves with reduced motion on');
  console.log(`done ${size} keep awake, saved settings, reduced motion`);
}

// Everything addressed to Spotify is answered here; nothing leaves this computer.
async function pretendSpotify({ send, js, click, shot, quiet, check, until, size, intercept }) {
  let playing = null;
  const song = (n, title) => {
    const id = names[n];
    return { is_playing: true, currently_playing_type: 'track', progress_ms: 0, item: {
      type: 'track', name: title, duration_ms: 200000, artists: [{ name: 'Test Artist' }],
      external_urls: { spotify: `https://open.spotify.com/track/${id}` },
      album: { id: `test-${id}`, name: id, artists: [{ name: 'Test Artist' }],
        images: [{ url: `https://i.scdn.co/image/${id}`, width: 640 }],
        external_urls: { spotify: `https://open.spotify.com/album/${id}` } } } };
  };
  const own = makeServer({
    clientId: async () => 'pretendclientid12345',
    spotify: async () => (playing instanceof Error ? Promise.reject(playing)
      : playing ? new Response(JSON.stringify(playing)) : new Response(null, { status: 204 })),
  });
  await new Promise((ok) => { own.listen(0, '127.0.0.1', ok); });
  const home = `http://127.0.0.1:${own.address().port}/`;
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
    } else {
      answer(200, { 'Content-Type': 'image/svg+xml' }, readFileSync(join(covers640, `${to.pathname.split('/').pop()}.svg`), 'utf8'));
    }
  });
  await send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
  const message = `document.querySelector('#message').textContent`;
  try {
    playing = song(0, 'First song');
    await send('Page.navigate', { url: home });
    await until(`${message}.startsWith('Welcome')`);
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
    await click('#connect'); await sleep(300);
    if (await js(`localStorage.getItem('vinylroom.tokens')`) !== null) problems.push('login kept after disconnecting');
  } finally {
    own.closeAllConnections();
    own.close();
  }
}

const results = await Promise.allSettled([run('1920x1080', buttons), run('1920x1080', moreButtons), run('2560x1440', pretendSpotify), run('1920x1080', settingsAndMotion), ...sizes.map((s) => run(s, looks))]);
for (const r of results) if (r.status === 'rejected') problems.push(String(r.reason));
server.close();
console.log(problems.length ? `\nPROBLEMS\n${problems.join('\n')}` : '\nAll checks passed');
process.exitCode = problems.length ? 1 : 0;
