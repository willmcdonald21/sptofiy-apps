import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthError } from '../public/js/auth.js';
import { createPlayback, IDLE_MS, PAUSED_MS, PLAYING_MS, readPlayback } from '../public/js/playback.js';

const track = (over = {}) => ({
  is_playing: true, currently_playing_type: 'track', progress_ms: 1000, device: { is_private_session: false },
  item: {
    type: 'track', name: 'Song', duration_ms: 200_000, is_local: false, artists: [{ name: 'A' }, { name: 'B' }],
    external_urls: { spotify: 'https://open.spotify.com/track/t1' },
    album: {
      id: 'al1', name: 'Album', artists: [{ name: 'A' }], external_urls: { spotify: 'https://open.spotify.com/album/al1' },
      images: [{ url: 'https://i.scdn.co/s', width: 64 }, { url: 'https://i.scdn.co/l', width: 640 }, { url: 'https://i.scdn.co/m', width: 300 }],
    },
  },
  ...over,
});
const withItem = (item) => track({ item: { ...track().item, ...item } });

test('a song: album, links, all artists and the largest image', () => {
  const r = readPlayback(track());
  assert.deepEqual([r.kind, r.title, r.artist, r.playing, r.endsIn], ['track', 'Song', 'A, B', true, 199_000]);
  assert.deepEqual(r.album, { id: 'al1', name: 'Album', artist: 'A', image: 'https://i.scdn.co/l', url: 'https://open.spotify.com/album/al1' });
});

test('nothing playing, ads and gaps between songs', () => {
  assert.equal(readPlayback(null).kind, 'none');
  assert.deepEqual([readPlayback(track({ currently_playing_type: 'ad', item: null })).kind], ['ad']);
  assert.equal(readPlayback(track({ currently_playing_type: 'unknown', item: null })).kind, 'ad');
  assert.equal(readPlayback(track({ item: null, is_playing: false })).kind, 'none');
});

test('podcasts and local files have no album cover', () => {
  const podcast = readPlayback(track({ currently_playing_type: 'episode', item: { type: 'episode', name: 'Ep', show: { name: 'Show' } } }));
  assert.deepEqual([podcast.kind, podcast.title, podcast.artist], ['plain', 'Ep', 'Show']);
  const local = readPlayback(withItem({ is_local: true, external_urls: {}, album: { id: null, name: 'Mine', images: [] } }));
  assert.deepEqual([local.kind, local.title, local.url], ['plain', 'Song', '']);
});

test('missing artwork and private sessions', () => {
  assert.equal(readPlayback(withItem({ album: { id: 'x', images: [] } })).album.image, '');
  const hidden = readPlayback(track({ item: null, is_playing: false, device: { is_private_session: true } }));
  assert.deepEqual([hidden.kind, hidden.isPrivate], ['none', true]);
});

test('links that are not Spotify pages are dropped', () => {
  assert.equal(readPlayback(withItem({ external_urls: { spotify: 'javascript:alert(1)' } })).url, '');
});

const ok = (body) => new Response(JSON.stringify(body), { status: 200 });
const fail = (status, body = {}, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const settle = () => new Promise((r) => { setTimeout(r, 5); });

function setup({ replies = [], getToken, due = null } = {}) {
  const s = { now: 0, timer: null, calls: [], reports: [], problem: null, expired: null, disconnected: false, due };
  s.auth = {
    getToken: getToken ?? (async (rejected) => (rejected ? 'fresh' : 'token')),
    disconnect() { s.disconnected = true; },
  };
  s.playback = createPlayback({
    auth: s.auth,
    onReport: (r) => s.reports.push(r),
    onProblem: (p) => { s.problem = p; },
    onExpired: (k) => { s.expired = k; },
    dueIn: () => s.due,
    now: () => s.now,
    setTimer: (fn, ms) => { s.timer = { fn, ms }; return s.timer; },
    clearTimer: (t) => { if (t && t === s.timer) s.timer = null; },
    fetch: async (url, options) => {
      s.calls.push(options.headers.Authorization);
      const reply = replies.shift();
      if (reply instanceof Error) throw reply;
      return reply;
    },
  });
  // Let the current timer run out.
  s.tick = async () => { const t = s.timer; s.timer = null; s.now += t.ms; t.fn(); await settle(); };
  return s;
}

test('checks every 5 seconds playing, and less often paused or idle', async () => {
  const s = setup({ replies: [ok(track()), ok(track({ is_playing: false })), new Response(null, { status: 204 })] });
  s.playback.start();
  await s.tick(); assert.equal(s.timer.ms, PLAYING_MS);
  await s.tick(); assert.equal(s.timer.ms, PAUSED_MS);
  await s.tick(); assert.equal(s.timer.ms, IDLE_MS);
  assert.deepEqual(s.reports.map((r) => r.kind), ['track', 'track', 'none']);
});

test('checks sooner for a waiting album or the end of a song', async () => {
  const s = setup({ replies: [ok(track()), ok(track({ progress_ms: 198_000 }))], due: 3000 });
  s.playback.start();
  await s.tick(); assert.equal(s.timer.ms, 3050);
  s.due = null;
  await s.tick(); assert.equal(s.timer.ms, 2500);
});

test('two checks never run together', async () => {
  let finish;
  const s = setup({ replies: [new Promise((r) => { finish = r; }), ok(track())] });
  s.playback.start();
  await s.tick();
  s.playback.nudge(); s.playback.start(); s.playback.nudge();
  assert.equal(s.timer, null);
  s.playback.stop(); s.playback.start();
  assert.equal(s.timer, null);
  finish(ok(track())); await settle();
  assert.equal(s.calls.length, 1);
  assert.notEqual(s.timer, null);
});

test('stopping during a check ignores its answer', async () => {
  let finish;
  const s = setup({ replies: [new Promise((r) => { finish = r; })] });
  s.playback.start(); await s.tick();
  s.playback.stop(); finish(ok(track())); await settle();
  assert.deepEqual([s.reports.length, s.timer], [0, null]);
});

test('rate limits obey Retry-After, even when nudged', async () => {
  const s = setup({ replies: [fail(429, {}, { 'Retry-After': '42' }), ok(track())] });
  s.playback.start(); await s.tick();
  assert.equal(s.timer.ms, 42_000);
  assert.match(s.problem, /42 seconds/);
  s.now += 10_000; s.playback.nudge();
  assert.equal(s.timer.ms, 32_000);
  await s.tick();
  assert.deepEqual([s.calls.length, s.problem], [2, null]);
});

test('a used-up quota waits as long as Spotify says, or an hour if it does not', async () => {
  const body = { error: { reason: 'QUOTA_EXCEEDED' } };
  const s = setup({ replies: [fail(429, body, { 'Retry-After': '7200' }), fail(429, body)] });
  s.playback.start();
  await s.tick(); assert.equal(s.timer.ms, 7_200_000);
  await s.tick(); assert.equal(s.timer.ms, 3_600_000);
});

test('lost internet: backs off, keeps the room, then recovers', async () => {
  const s = setup({ replies: [new Error('offline'), fail(502), fail(500), ok(track())] });
  s.playback.start();
  const waits = [];
  for (let i = 0; i < 3; i++) { await s.tick(); waits.push(s.timer.ms); }
  assert.deepEqual(waits, [5000, 10_000, 20_000]);
  assert.match(s.problem, /Can't reach Spotify/);
  assert.equal(s.reports.length, 0);
  await s.tick();
  assert.equal(s.problem, null);
});

test('a rejected token is refreshed once, then the login counts as ended', async () => {
  const s = setup({ replies: [fail(401), ok(track()), fail(401), fail(401)] });
  s.playback.start();
  await s.tick();
  assert.deepEqual(s.calls, ['Bearer token', 'Bearer fresh']);
  assert.equal(s.expired, null);
  await s.tick();
  assert.deepEqual([s.expired, s.disconnected, s.timer], ['expired', true, null]);
});

test('an expired login stops checking; a login break is waited out', async () => {
  const gone = setup({ getToken: async () => { throw new AuthError('expired'); } });
  gone.playback.start(); await gone.tick();
  assert.deepEqual([gone.expired, gone.timer], ['expired', null]);
  const busy = setup({ getToken: async () => { throw new AuthError('busy', 20); } });
  busy.playback.start(); await busy.tick();
  assert.deepEqual([busy.expired, busy.timer.ms], [null, 20_000]);
});
