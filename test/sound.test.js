import test from 'node:test';
import assert from 'node:assert/strict';
import { createSound } from '../public/js/sound.js';

const fakeButton = () => ({ querySelector: () => ({}), classList: { toggle() {} } });
const settle = () => new Promise((done) => { setTimeout(done, 5); });

function setup({ canStream = true, connects = true, load, replies = [] } = {}) {
  const s = { said: [], sent: [], players: [], logins: 0, changes: 0, waits: [], button: fakeButton() };
  s.auth = { connected: true, canControl: true, canStream, getToken: async () => 'token' };
  class Player {
    constructor(options) { Object.assign(this, { options, on: {}, active: 0, resumed: 0, closed: false }); s.players.push(this); }
    addListener(event, fn) { this.on[event] = fn; }
    activateElement() { this.active++; }
    resume() { this.resumed++; }
    disconnect() { this.closed = true; }
    async connect() { return connects; }
  }
  s.sound = createSound({
    auth: s.auth, button: s.button, say: (t) => s.said.push(t), login: () => s.logins++, onChanged: () => s.changes++,
    send: async (path, method) => { s.sent.push(`${method} ${path}`); return { problem: replies.shift() ?? null }; },
    load: load ?? (async () => Player),
    wait: (ms) => new Promise((done) => { s.waits.push([ms, done]); }),
  });
  s.pass = async (ms) => { for (const w of s.waits.splice(0)) if (w[0] === ms) w[1](); else s.waits.push(w); await settle(); };
  s.click = async () => { s.button.onclick(); await settle(); return s.players.at(-1); };
  return s;
}

test('asks for permission first, and loads nothing before the click', async () => {
  let loads = 0;
  const s = setup({ canStream: false, load: async () => { loads++; } });
  assert.equal(s.button.ariaLabel, 'Allow sound here');
  await s.click();
  assert.deepEqual([s.logins, loads], [1, 0]);
});

test('becomes a device, moves the music here once, and stops', async () => {
  const s = setup();
  const p = await s.click();
  assert.deepEqual([p.options.name, p.active, s.button.ariaLabel], ['Vinyl Room', 1, 'Starting sound…']);
  assert.equal(await new Promise((ok) => { p.options.getOAuthToken(ok); }), 'token');
  p.on.ready({ device_id: 'dev1' }); await settle();
  assert.deepEqual([s.sent, s.button.ariaLabel], [['POST /api/device?id=dev1'], 'Stop sound here']);
  p.on.not_ready({}); p.on.ready({ device_id: 'dev1' }); await settle();
  assert.equal(s.sent.length, 1); // a reconnection doesn't take the music back
  await s.click();
  assert.deepEqual([p.closed, s.button.ariaLabel, s.players.length], [true, 'Play sound here', 1]);
  p.on.ready({ device_id: 'dev1' }); await settle();
  assert.equal(s.button.ariaLabel, 'Play sound here'); // late news is ignored
});

test('the room looks again only when the song or pause really changes', async () => {
  const s = setup();
  const p = await s.click();
  const now = (paused, uri) => ({ paused, track_window: { current_track: { uri } } });
  for (const n of [now(false, 'a'), now(false, 'a'), now(true, 'a'), now(true, 'b'), null]) p.on.player_state_changed(n);
  assert.equal(s.changes, 4);
});

test('a new device that Spotify does not know yet is tried again', async () => {
  const s = setup({ replies: ['no', 'no'] });
  (await s.click()).on.ready({ device_id: 'd' }); await settle();
  await s.pass(1000); await s.pass(1000);
  assert.equal(s.sent.length, 3);
  assert.match(s.said.at(-1), /now plays/);
});

test('a blocked browser needs one more click', async () => {
  const s = setup();
  const p = await s.click();
  p.on.ready({ device_id: 'd' }); p.on.autoplay_failed(); await settle();
  assert.equal(s.button.ariaLabel, 'Play sound here');
  await s.click();
  assert.deepEqual([p.active, p.resumed, p.closed, s.button.ariaLabel], [2, 1, false, 'Stop sound here']);
});

test('every failure stops the player and says why', async () => {
  for (const [event, words] of [['initialization_error', /Chrome/], ['authentication_error', /login/], ['account_error', /Premium/]]) {
    const s = setup();
    const p = await s.click();
    p.on[event]({ message: 'x' });
    assert.match(s.said.at(-1), words);
    assert.deepEqual([p.closed, s.button.ariaLabel], [true, 'Play sound here']);
  }
  const offline = setup({ load: async () => { throw new Error('x'); } });
  await offline.click();
  assert.match(offline.said.at(-1), /internet/);
  const refused = setup({ connects: false });
  await refused.click(); await refused.pass(1000);
  assert.match(refused.said.at(-1), /internet/);
  const silent = setup();
  await silent.click(); await silent.pass(20_000);
  assert.match(silent.said.at(-1), /internet/);
});

test('disconnecting Spotify stops the sound and hides the button', async () => {
  const s = setup();
  const p = await s.click();
  p.on.ready({ device_id: 'd' }); await settle();
  s.auth.connected = s.auth.canControl = s.auth.canStream = false;
  s.sound.refresh();
  assert.deepEqual([p.closed, s.button.hidden], [true, true]);
});

test('a login from before the playback buttons existed is still offered sound', () => {
  const button = fakeButton();
  createSound({ auth: { connected: true, canControl: false, canStream: false }, button });
  assert.deepEqual([button.hidden, button.ariaLabel], [false, 'Allow sound here']);
});
