// Developer helper: starts a hidden browser with an empty profile and controls it.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const browserPath = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);

export const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function connect(address, onEvent) {
  const ws = new WebSocket(address);
  await new Promise((ok) => { ws.onopen = ok; });
  let next = 0;
  const waiting = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { waiting.get(m.id)(m); waiting.delete(m.id); } else onEvent(m);
  };
  return {
    close: () => ws.close(),
    send: (method, params = {}) => new Promise((ok) => {
      waiting.set(++next, ok);
      ws.send(JSON.stringify({ id: next, method, params }));
    }),
  };
}

export async function openBrowser({ width, height, onEvent = () => {}, onError = () => {}, flags = [] }) {
  const profile = mkdtempSync(join(tmpdir(), 'vinyl-room-'));
  const child = spawn(browserPath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--hide-scrollbars', `--window-size=${width},${height}`, ...flags, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe'] });
  const exited = new Promise((r) => { child.once('exit', r); });
  const close = async () => {
    child.kill();
    await exited;
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temp folder */ }
  };
  try {
    const address = await new Promise((ok, fail) => {
      let text = '';
      child.stderr.on('data', (d) => { text += d; const m = text.match(/ws:\/\/[^\s]+/); if (m) ok(m[0]); });
      setTimeout(() => fail(new Error('Browser did not start')), 20000).unref();
    });
    const targets = await (await fetch(`http://${new URL(address).host}/json`)).json();
    const whole = await connect(address, () => {});
    const page = await connect(targets.find((t) => t.type === 'page').webSocketDebuggerUrl, onEvent);
    const { send } = page;
    // `gesture` makes the browser treat it as a real click, as full screen needs.
    const js = async (expression, gesture = false) => {
      const { result } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: gesture });
      if (result.exceptionDetails) onError(`${result.exceptionDetails.text} in ${expression}`);
      return result.result.value;
    };
    await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
    return { send, js, sendToBrowser: whole.send, close: async () => { page.close(); whole.close(); await close(); } };
  } catch (err) {
    await close();
    throw err;
  }
}
