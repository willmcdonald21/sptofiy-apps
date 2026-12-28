import test from 'node:test';
import assert from 'node:assert/strict';
import { createSender, explain, readSong } from '../public/js/remote.js';

test('every refusal gets a helpful message', () => {
  assert.equal(explain(204, null), null);
  assert.match(explain(404, { error: { reason: 'NO_ACTIVE_DEVICE' } }), /Spotify app/);
  assert.match(explain(403, { error: { message: 'Insufficient client scope' } }), /permission/);
  assert.match(explain(403, { error: { reason: 'PREMIUM_REQUIRED' } }), /Premium/);
  assert.match(explain(403, { error: { message: 'Restriction violated' } }), /right now/);
  assert.match(explain(502, {}), /reach Spotify/);
});

test('songs and episodes are read safely', () => {
  const images = [{ url: 'https://i.scdn.co/l', width: 640 }, { url: 'https://i.scdn.co/s', width: 64 }, { url: 'http://x/y', width: 90 }];
  const song = readSong({ name: 'S', uri: 'u', artists: [{ name: 'A' }, { name: 'B' }], album: { images }, external_urls: { spotify: 'https://open.spotify.com/track/1' } });
  assert.deepEqual(song, { title: 'S', artist: 'A, B', uri: 'u', url: 'https://open.spotify.com/track/1', image: 'https://i.scdn.co/s' });
  assert.equal(readSong({ name: 'E', show: { name: 'Show' }, external_urls: { spotify: 'javascript:x' } }).url, '');
  assert.equal(readSong({ name: 'E', show: { name: 'Show' } }).artist, 'Show');
  assert.equal(readSong(null), null);
});

test('a rejected token is renewed once, and a break asked by Spotify is kept', async () => {
  const calls = [];
  const replies = [new Response('{}', { status: 401 }), new Response(null, { status: 204 }), new Response('{}', { status: 429, headers: { 'Retry-After': '20' } }), new Response(null, { status: 204 })];
  let now = 0;
  const send = createSender({
    auth: { getToken: async (old) => (old ? 'new' : 'old') }, now: () => now,
    fetch: async (path, { method, headers }) => { calls.push([path, method, headers.Authorization]); return replies.shift(); },
  });
  assert.equal((await send('/api/control/next', 'POST')).problem, null);
  assert.deepEqual(calls.map((c) => c[2]), ['Bearer old', 'Bearer new']);
  assert.match((await send('/api/queue')).problem, /break/);
  now = 19_000;
  assert.match((await send('/api/queue')).problem, /break/);
  assert.equal(calls.length, 3);
  now = 20_000;
  assert.equal((await send('/api/queue')).problem, null);
});
