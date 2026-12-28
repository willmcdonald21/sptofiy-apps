import test from 'node:test';
import assert from 'node:assert/strict';
import { createPile, MAX_COVERS } from '../public/js/pile.js';

const album = (id) => ({ id, name: `Album ${id}`, artist: 'Someone', image: `/${id}.svg`, url: '' });
const ids = (pile) => pile.covers.map((c) => c.id).join('');

function player(pile) {
  let now = 0;
  return {
    see: (id, playing = true) => pile.observe({ album: id && album(id), playing, now }),
    wait: (ms) => { now += ms; },
    play(id) { this.see(id); this.wait(3000); return this.see(id); },
  };
}

test('a new album joins only after 3 seconds of play', () => {
  const pile = createPile();
  const p = player(pile);
  assert.equal(p.see('a'), false);
  p.wait(2999);
  assert.equal(p.see('a'), false);
  p.wait(1);
  assert.equal(p.see('a'), true);
  assert.equal(ids(pile), 'a');
});

test('skipping quickly through albums adds only the one that stays', () => {
  const pile = createPile();
  const p = player(pile);
  for (const id of 'abcd') { p.see(id); p.wait(1000); }
  assert.equal(ids(pile), '');
  p.play('e');
  assert.equal(ids(pile), 'e');
});

test('another song from the current album adds nothing', () => {
  const pile = createPile();
  const p = player(pile);
  p.play('a');
  const before = pile.covers;
  p.wait(9000);
  assert.equal(p.see('a'), false);
  assert.equal(pile.covers, before);
});

test('time spent paused does not count', () => {
  const pile = createPile();
  const p = player(pile);
  p.see('a');
  p.wait(1000);
  p.see('a', false);
  p.wait(60000);
  p.see('a', true);
  assert.equal(ids(pile), '');
  p.wait(3000);
  p.see('a');
  assert.equal(ids(pile), 'a');
});

test('peeking at another album and returning restarts the wait', () => {
  const pile = createPile();
  const p = player(pile);
  p.play('a');
  p.see('b'); p.wait(2000);
  p.see('a'); p.wait(2000);
  p.see('b'); p.wait(2000);
  p.see('b');
  assert.equal(ids(pile), 'a');
});

test('a returning album moves to the top, keeps its position, no duplicate', () => {
  const pile = createPile();
  const p = player(pile);
  for (const id of 'abc') p.play(id);
  const { rot, dx, dy } = pile.covers[0];
  p.play('a');
  assert.equal(ids(pile), 'bca');
  assert.deepEqual([pile.top.rot, pile.top.dx, pile.top.dy], [rot, dx, dy]);
});

test('covers never move when others are added', () => {
  const pile = createPile();
  const p = player(pile);
  p.play('a');
  const first = { ...pile.covers[0] };
  p.play('b'); p.play('c');
  assert.deepEqual(pile.covers[0], first);
});

test('the pile holds 12 and drops the oldest from the bottom', () => {
  const pile = createPile();
  const p = player(pile);
  for (const id of 'abcdefghijklmn') p.play(id);
  assert.equal(pile.covers.length, MAX_COVERS);
  assert.equal(ids(pile), 'cdefghijklmn');
});

test('nothing playing, or no album ID, changes nothing', () => {
  const pile = createPile();
  const p = player(pile);
  p.play('a');
  p.see(null); p.wait(5000);
  assert.equal(p.see(null), false);
  assert.equal(ids(pile), 'a');
});

test('the pile survives a refresh exactly', () => {
  const pile = createPile();
  const p = player(pile);
  for (const id of 'abc') p.play(id);
  const saved = JSON.parse(JSON.stringify(pile.serialize()));
  assert.deepEqual(createPile({ saved }).covers, pile.covers);
});

test('damaged saved data is ignored', () => {
  assert.equal(createPile({ saved: 'nonsense' }).covers.length, 0);
  const good = { ...album('a'), rot: 1, dx: 2, dy: 3 };
  const saved = [good, null, { id: 5 }, { ...album('b') }, { ...good, rot: 4 }];
  const pile = createPile({ saved });
  assert.equal(ids(pile), 'a');
  assert.equal(pile.top.rot, 4);
});

test('clear keeps the current album only when asked', () => {
  const pile = createPile();
  const p = player(pile);
  for (const id of 'abc') p.play(id);
  pile.clear({ keepCurrent: true });
  assert.equal(ids(pile), 'c');
  pile.clear();
  assert.equal(ids(pile), '');
});
