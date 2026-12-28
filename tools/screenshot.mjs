// Developer check, in a real browser. At the same time it:
//  - presses every demo button once and confirms the label matches the top cover
//  - saves screenshots of a ready-made pile at each screen size
// Usage: node tools/screenshot.mjs 1920x1080 2560x1440

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeServer } from '../server.mjs';

const browserPath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);
const out = fileURLToPath(new URL('../screenshots/', import.meta.url));
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
const sizes = process.argv.slice(2);
if (!sizes.length) sizes.push('1920x1080', '2560x1440', '3440x1440');

const server = makeServer();
await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });
const url = `http://127.0.0.1:${server.address().port}/?demo=1`;
const problems = [];

async function run(size, scenario) {
  const [width, height] = size.split('x').map(Number);
  const profile = mkdtempSync(join(tmpdir(), 'vinyl-room-'));
  const browser = spawn(browserPath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const closed = new Promise((r) => { browser.once('exit', r); });
  try {
    const address = await new Promise((ok, fail) => {
      let text = '';
      browser.stderr.on('data', (d) => { text += d; const m = text.match(/ws:\/\/[^\s]+/); if (m) ok(m[0]); });
      setTimeout(() => fail(new Error('Browser did not start')), 20000).unref();
    });
    const targets = await (await fetch(`http://${new URL(address).host}/json`)).json();
    const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((ok) => { ws.onopen = ok; });
    let next = 0;
    const waiting = new Map();
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) { waiting.get(m.id)(m); waiting.delete(m.id); }
      if (m.method === 'Runtime.exceptionThrown') problems.push(`${size}: ${m.params.exceptionDetails.exception?.description}`);
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push(`${size}: ${m.params.entry.text}`);
    };
    const send = (method, params = {}) => new Promise((ok) => {
      waiting.set(++next, ok);
      ws.send(JSON.stringify({ id: next, method, params }));
    });
    const js = async (expression) => {
      const { result } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) problems.push(`${size}: ${result.exceptionDetails.text} in ${expression}`);
      return result.result.value;
    };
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
      for (let i = 0; i < 80; i++) { if (await js(condition)) return; await sleep(100); }
      problems.push(`${size}: timed out waiting for ${condition}`);
    };
    const seed = (count) => `localStorage.setItem('vinylroom.pile.demo', '${JSON.stringify(seededPile(count))}')`;

    await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const move = (x) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: height / 2 });
    await scenario({ send, js, click, shot, quiet, check, until, seed, move, size });
    ws.close();
  } finally {
    browser.kill();
    await closed;
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temp folder */ }
  }
}

const names = ['paper-moons', 'orange-hours', 'greenhouse', 'slow-harbor', 'night-laundry', 'static-bloom'];
const seededPile = (count) => Array.from({ length: count }, (_, i) => ({
  id: `demo-${names[(i + 12 - count) % 6]}${i < count - 6 ? '-copy' : ''}`,
  name: 'Album', artist: 'Artist', image: `/covers/${names[(i + 12 - count) % 6]}.svg`, url: '',
  rot: [-6, 4, 8, -3, 6, -8, 2, -5, 7, -2, 5, -4][i], dx: [9, -12, 4, 14, -7, 2][i % 6], dy: [-6, 8, 3, -9, 5, 0][i % 6],
}));
const covers = (n) => `document.querySelectorAll('.cover').length === ${n}`;

async function buttons({ send, js, click, check, until, move, size }) {
  await send('Page.navigate', { url });
  await until(covers(1)); await check('first album', 1);
  await click('#demo-song');
  await until(`document.querySelector('#song').textContent === 'Tidewater'`); await check('next song', 1);
  await click('#demo-album'); await sleep(2500); await check('new album, still waiting', 1);
  await until(covers(2)); await check('new album', 2);
  for (let i = 3; i <= 6; i++) { await click('#demo-album'); await until(covers(i)); await check(`album ${i}`, i); }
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

const results = await Promise.allSettled([run('1920x1080', buttons), ...sizes.map((s) => run(s, looks))]);
for (const r of results) if (r.status === 'rejected') problems.push(String(r.reason));
server.close();
console.log(problems.length ? `\nPROBLEMS\n${problems.join('\n')}` : '\nAll checks passed');
process.exitCode = problems.length ? 1 : 0;
