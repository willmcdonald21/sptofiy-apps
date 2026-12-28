import test from 'node:test';
import assert from 'node:assert/strict';
import { createPile } from '../public/js/pile.js';
import { createRoom, IDLE_MS } from '../public/js/room.js';
import { sideBySideSpots } from '../public/js/scene.js';
import { createSettings, DEFAULTS } from '../public/js/settings.js';

const album = (id) => ({ id, name: id, artist: 'x', image: `/${id}.svg`, url: '' });
const track = (id, title = 'song', playing = true) => ({ kind: 'track', album: album(id), title, artist: 'x', playing });
const settle = () => new Promise((r) => { setImmediate(r); });

function setup(loadImage = async () => {}) {
  let now = 0;
  const shown = { top: null, plain: null, title: '', idle: false, playing: false };
  const timers = [];
  const pile = createPile();
  const room = createRoom({
    pile, loadImage, save() {}, now: () => now,
    setTimer: (fn, ms) => timers.push({ fn, ms }),
    clearTimer: (id) => { if (id) timers[id - 1] = null; },
    scene: {
      showCovers: (c, o) => { shown.top = c.at(-1)?.id ?? null; shown.plain = o.plainRecord; },
      showSong: (t) => { shown.title = t; },
      setPlaying: (v) => { shown.playing = v; },
      setIdle: (v) => { shown.idle = v; },
    },
  });
  const play = async (id, title) => {
    room.update(track(id, title)); now += 3000; room.update(track(id, title)); await settle();
  };
  return { room, pile, shown, timers, play, wait: (ms) => { now += ms; } };
}

test('title, label and cover all wait and change together', async () => {
  const { room, shown, play, wait } = setup();
  await play('a', 'one');
  room.update(track('b', 'two')); await settle();
  assert.deepEqual([shown.top, shown.title], ['a', 'one']);
  wait(3000); room.update(track('b', 'two')); await settle();
  assert.deepEqual([shown.top, shown.title], ['b', 'two']);
});

test('a slow cover never replaces a newer one', async () => {
  const loads = {};
  const { shown, play } = setup((src) => new Promise((r) => { loads[src] = r; }));
  await play('a'); await play('b');
  loads['/b.svg'](); await settle();
  loads['/a.svg'](); await settle();
  assert.equal(shown.top, 'b');
});

test('ads change nothing; podcasts use the plain label; the album comes back', async () => {
  const { room, shown, pile, play } = setup();
  await play('a', 'one');
  room.update({ kind: 'ad', playing: true });
  assert.deepEqual([shown.top, shown.plain, shown.title], ['a', false, 'one']);
  room.update({ kind: 'plain', title: 'Episode', artist: 'Show', playing: true });
  assert.deepEqual([shown.plain, shown.title, pile.covers.length], [true, 'Episode', 1]);
  room.update(track('a', 'one')); await settle();
  assert.deepEqual([shown.top, shown.plain, shown.title], ['a', false, 'one']);
});

test('dims once after 5 minutes without playing, and wakes on play', async () => {
  const { room, shown, timers, play } = setup();
  await play('a');
  room.update(track('a', 'song', false));
  room.update(track('a', 'song', false));
  const active = timers.filter(Boolean);
  assert.equal(active.length, 1);
  assert.equal(active[0].ms, IDLE_MS);
  active[0].fn();
  assert.equal(shown.idle, true);
  room.update(track('a'));
  assert.equal(shown.idle, false);
});

test('clear keeps the playing album, and empties the pile when paused', async () => {
  const { room, shown, pile, play } = setup();
  await play('a'); await play('b');
  room.clear();
  assert.deepEqual([shown.top, pile.covers.length], ['b', 1]);
  room.update(track('b', 'song', false));
  room.clear();
  assert.deepEqual([shown.top, shown.title], [null, '']);
});

test('side-by-side covers never overlap or leave the scene', () => {
  for (let n = 1; n <= 12; n++) {
    const spots = sideBySideSpots(n);
    assert.equal(spots.length, n);
    spots.forEach((a, i) => {
      assert.ok(a.x + a.size <= 1600 && a.y + a.size <= 900);
      for (const b of spots.slice(i + 1)) {
        const apart = a.x + a.size <= b.x || b.x + b.size <= a.x || a.y + a.size <= b.y || b.y + b.size <= a.y;
        assert.ok(apart, `${n} covers`);
      }
    });
  }
});

test('settings are remembered and bad saved values ignored', () => {
  const data = {};
  const storage = { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
  createSettings(storage, () => {}).set('lamp', 20);
  assert.equal(createSettings(storage, () => {}).values.lamp, 20);
  data['vinylroom.settings'] = '{"lamp":"loud","rain":900}';
  assert.deepEqual(createSettings(storage, () => {}).values, { ...DEFAULTS, rain: 100 });
  data['vinylroom.settings'] = '{broken';
  assert.deepEqual(createSettings(storage, () => {}).values, DEFAULTS);
});
