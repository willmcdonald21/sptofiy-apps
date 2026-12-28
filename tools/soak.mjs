// Developer check: can Vinyl Room run for hours? About a minute per mode.
//   node tools/soak.mjs memory   runs the clock 100 times faster, with a new album
//                                every few "seconds", and watches for growth
//                                (add a number for more minutes: memory 5)
//   node tools/soak.mjs repaint  redecorates and changes the back wall again and again,
//                                and watches for growth
//   node tools/soak.mjs cpu      measures processor use at normal speed
//   add snow or fireplace to memory or cpu to check those instead of rain
// Everything addressed to Spotify is answered here; nothing leaves this computer.

import { execFileSync } from 'node:child_process';
import { makeServer } from '../server.mjs';
import { openBrowser, sleep } from './browser.mjs';

const mode = process.argv[2] ?? 'memory';
const SPEED = 100;
const extra = process.argv.slice(3);
const SAMPLES = 6 * (Number(extra.find((x) => x > 0)) || 1);
const view = extra.find((x) => ['snow', 'fireplace'].includes(x)) ?? 'rain';
const range = view === 'fireplace' ? 'fire' : view;
let album = 0;
let checks = 0;
let refreshes = 0;
const problems = [];

const server = makeServer({
  clientId: async () => 'pretendclientid12345',
  spotify: async () => {
    checks++;
    const id = Math.floor(mode === 'memory' ? checks / 4 : 0);
    album = id;
    return new Response(JSON.stringify({ is_playing: true, currently_playing_type: 'track', progress_ms: 0, item: {
      type: 'track', name: `Song ${checks}`, duration_ms: 200000, artists: [{ name: 'Artist' }],
      external_urls: { spotify: 'https://open.spotify.com/track/x' },
      album: { id: `album${id}`, name: `Album ${id}`, artists: [{ name: 'Artist' }],
        images: [{ url: `https://i.scdn.co/image/${id}`, width: 640 }],
        external_urls: { spotify: 'https://open.spotify.com/album/x' } } } }));
  },
});
await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });

let jpeg = '';
const browser = await openBrowser({
  width: 2560,
  height: 1440,
  flags: ['--enable-gpu'],
  onError: (text) => problems.push(text),
  onEvent: ({ method, params }) => {
    if (method === 'Runtime.exceptionThrown') problems.push(params.exceptionDetails.exception?.description);
    if (method !== 'Fetch.requestPaused') return;
    const token = params.request.url.endsWith('/api/token');
    if (token) refreshes++;
    send('Fetch.fulfillRequest', {
      requestId: params.requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: token ? 'application/json' : 'image/jpeg' }, { name: 'Access-Control-Allow-Origin', value: '*' }],
      body: token ? Buffer.from(`{"access_token":"a${refreshes}","refresh_token":"r${refreshes}","expires_in":3600}`).toString('base64') : jpeg,
    });
  },
});
const { send, js, sendToBrowser } = browser;

// Processor seconds used so far, by each part of the browser.
async function processes() {
  const { result } = await sendToBrowser('SystemInfo.getProcessInfo');
  return result.processInfo;
}
function megabytes(ids) {
  const out = execFileSync('powershell', ['-NoProfile', '-Command',
    `(Get-Process -Id ${ids.join(',')} | Measure-Object PrivateMemorySize64 -Sum).Sum / 1MB`], { encoding: 'utf8' });
  return Math.round(Number(out));
}

try {
  await send('Emulation.setDeviceMetricsOverride', { width: 2560, height: 1440, deviceScaleFactor: 1, mobile: false });
  const home = `http://127.0.0.1:${server.address().port}`;
  await send('Page.navigate', { url: `${home}/covers/night-laundry.svg` }); await sleep(500);
  jpeg = (await send('Page.captureScreenshot', { format: 'jpeg', quality: 85, clip: { x: 0, y: 0, width: 640, height: 640, scale: 1 } })).result.data;
  await send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
  await js(`localStorage.setItem('vinylroom.tokens', JSON.stringify({ access: 'a', refresh: 'r', expiresAt: Date.now() + 3600000 }))`);
  if (mode === 'memory') {
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `{
      const real = { set: setTimeout, perf: performance.now.bind(performance), date: Date.now, raf: requestAnimationFrame };
      const start = real.date();
      window.setTimeout = (fn, ms = 0, ...a) => real.set.call(window, fn, ms >= 400 ? ms / ${SPEED} : ms, ...a);
      performance.now = () => real.perf() * ${SPEED};
      Date.now = () => start + (real.date() - start) * ${SPEED};
      window.requestAnimationFrame = (fn) => real.raf.call(window, (t) => fn(t * ${SPEED}));
    }` });
  }
  await send('Page.navigate', { url: `${home}/` });
  await sleep(6000);
  if (view !== 'rain') {
    await js(`document.querySelector('[data-choice=view-${view}]').click()`);
    for (let i = 0; i < 300 && await js(`document.body.dataset.view !== '${view}'`); i++) await sleep(100);
    if (await js(`document.body.dataset.view !== '${view}'`)) problems.push(`${view} never appeared`);
    await sleep(2000);
  }

  if (mode === 'memory') {
    const samples = [];
    for (let i = 0; i < SAMPLES; i++) {
      await send('HeapProfiler.collectGarbage');
      const heap = (await send('Runtime.getHeapUsage')).result.usedSize / 1e6;
      const dom = (await send('Memory.getDOMCounters')).result;
      const all = await processes();
      const sample = { albums: album, checks, refreshes, heapMB: Number(heap.toFixed(2)), nodes: dom.nodes, listeners: dom.jsEventListeners,
        pageMB: megabytes(all.filter((p) => p.type === 'renderer').map((p) => p.id)), graphicsMB: megabytes(all.filter((p) => p.type === 'GPU').map((p) => p.id)) };
      samples.push(sample);
      console.log(JSON.stringify(sample));
      if (i < SAMPLES - 1) await sleep(9000);
    }
    const a = samples[1]; // after the pile has filled up
    const b = samples.at(-1);
    if (b.albums < 200) problems.push('too few albums for a reliable answer');
    if (b.heapMB > a.heapMB + 1) problems.push('script memory grew');
    if (b.nodes > a.nodes + 100 || b.listeners > a.listeners + 20) problems.push('page elements or listeners grew');
    if (await js(`document.querySelectorAll('.cover').length`) !== 12) problems.push('the pile is not at 12');
  } else if (mode === 'repaint') {
    const room = `document.querySelector('#lamp-on').src`;
    const colors = ['forest', 'midnight', 'terracotta', 'mocha'];
    const views = ['snow', 'fireplace', 'rain'];
    const samples = [];
    for (let i = 0; i < 12; i++) {
      await js(`{ window.was = ${room}.length + ${room}.slice(-200); document.querySelector('[data-choice=wall-${colors[i % 4]}]').click(); document.querySelector('[data-choice=view-${views[i % 3]}]').click(); }`);
      let waited = 0;
      while (await js(`${room}.length + ${room}.slice(-200) === window.was`) && waited++ < 200) await sleep(100);
      if (waited >= 200) { problems.push('a repaint never finished'); break; }
      await sleep(300);
      await send('HeapProfiler.collectGarbage');
      const all = await processes();
      const mb = (type) => megabytes(all.filter((p) => p.type === type).map((p) => p.id));
      samples.push({ repaint: i + 1, pageMB: mb('renderer'), graphicsMB: mb('GPU'), nodes: (await send('Memory.getDOMCounters')).result.nodes });
      console.log(JSON.stringify(samples.at(-1)));
    }
    const most = (part, key) => Math.max(...part.map((s) => s[key]));
    for (const key of ['pageMB', 'graphicsMB']) if (most(samples.slice(8), key) > most(samples.slice(2, 8), key) + 60) problems.push(`${key} keeps growing with each repaint`);
  } else {
    const gpu = (await sendToBrowser('SystemInfo.getInfo')).result.gpu;
    console.log(`graphics: ${gpu.devices[0]?.deviceString || gpu.auxAttributes?.glRenderer}; ${gpu.auxAttributes?.glRenderer ?? ''}`);
    const measure = async (name) => {
      const total = async () => Object.fromEntries((await processes()).map((p) => [`${p.type}${p.id}`, p.cpuTime]));
      const from = await total(); const t = Date.now();
      await sleep(8000);
      const to = await total(); const seconds = (Date.now() - t) / 1000;
      const parts = Object.entries(to).map(([k, v]) => [k.replace(/\d+/, ''), ((v - (from[k] ?? 0)) / seconds) * 100]);
      console.log(`${name}: ${parts.reduce((s, p) => s + p[1], 0).toFixed(1)}% of one core  (${parts.map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')})`);
    };
    await measure(`playing, ${view}`);
    // holding the mouse over the bar keeps it, and its blurred glass, on screen
    await js(`document.querySelector('#controls').dispatchEvent(new Event('pointerenter')); document.querySelector('#handle').click()`); await sleep(500); await measure('  with the control bar showing');
    await js(`document.querySelector('#controls').dispatchEvent(new Event('pointerleave'))`);
    await js(`document.querySelector('#steam').style.display = 'none'`); await sleep(4000); await measure('  without steam');
    await js(`document.querySelector('[data-range=${range}]').value = 0; document.querySelector('[data-range=${range}]').dispatchEvent(new Event('input'))`); await measure(`  and without ${view === 'fireplace' ? 'flames' : view}`);
    await js(`document.querySelector('#steam').style.display = ''; document.querySelector('[data-range=${range}]').value = 60; document.querySelector('[data-range=${range}]').dispatchEvent(new Event('input'))`);
    const { result: { windowId } } = await send('Browser.getWindowForTarget');
    await send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'minimized' } }); await sleep(1000);
    let hidden = await js('document.hidden');
    if (!hidden) { await sendToBrowser('Target.createTarget', { url: 'about:blank' }); await sleep(1000); hidden = await js('document.hidden'); }
    if (hidden) {
      await measure('page hidden');
      const picture = `document.querySelector('#view').toDataURL()`;
      const before = await js(picture); await sleep(500);
      if (before !== await js(picture)) problems.push(`${view} still moving while hidden`);
      if (await js(`document.querySelector('#record').getAnimations()[0].playState`) !== 'paused') problems.push('record still spinning while hidden');
    } else problems.push('could not hide the page to test it');
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
console.log(problems.length ? `PROBLEMS\n${[...new Set(problems)].join('\n')}` : 'All checks passed');
process.exitCode = problems.length ? 1 : 0;
