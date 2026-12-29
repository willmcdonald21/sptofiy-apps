import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanDecor, isStandard } from '../public/js/decor.js';
import { existsSync } from 'node:fs';
import { ART, BACK_WALL, CHOICES, RIGHT_WALL, STANDARD } from '../public/js/paint.js';

test('nothing saved, or damaged data, gives the standard room', () => {
  for (const saved of [null, undefined, 'x', { wall: 'nope', photos: 'x', rightWall: 'yes' }, { mug: 'constructor', photos: [{}, 5] }]) {
    assert.equal(isStandard(cleanDecor(saved)), true);
  }
});

test('valid choices and photos are kept', () => {
  const photo = new Blob(['x']);
  const decor = cleanDecor({ wall: 'forest', rightWall: 'bookshelf', photos: [null, photo] });
  assert.deepEqual([decor.wall, decor.curtains, decor.rightWall, decor.photos[1]], ['forest', 'rose', 'bookshelf', photo]);
  assert.equal(isStandard(decor), false);
});

test('a room saved before lampshade colors existed keeps the cream shade', () => {
  assert.equal(cleanDecor({ wall: 'forest' }).shade, 'cream');
  assert.equal(cleanDecor({ shade: 'sage' }).shade, 'sage');
});

test('the right wall can hold both, pictures or the bookshelf, and starts with both', () => {
  assert.equal(cleanDecor(null).rightWall, 'both');
  for (const key of ['both', 'pictures', 'bookshelf']) {
    assert.ok(RIGHT_WALL[key]);
    assert.equal(cleanDecor({ rightWall: key }).rightWall, key);
    assert.equal(isStandard(cleanDecor({ rightWall: key })), key === 'both');
  }
});

test('the back wall can be rain, snow or a fireplace, and starts with rain', () => {
  assert.deepEqual(Object.keys(BACK_WALL), ['rain', 'snow', 'fireplace']);
  assert.equal(cleanDecor({ wall: 'forest', view: 'lava' }).view, 'rain'); // also rooms saved before this existed
  for (const key of Object.keys(BACK_WALL)) {
    assert.equal(cleanDecor({ view: key }).view, key);
    assert.equal(isStandard(cleanDecor({ view: key })), key === 'rain');
  }
});

test('every back wall has its picture', () => {
  assert.deepEqual(Object.keys(ART), Object.keys(BACK_WALL));
  for (const { src } of Object.values(ART)) assert.ok(existsSync(new URL(`../public${src}`, import.meta.url)), src);
  for (const key of Object.keys(BACK_WALL)) assert.ok(existsSync(new URL(`../public/scenes/small-${key}.webp`, import.meta.url)), key); // its button
});

test('the standard room is the first choice of each kind', () => {
  for (const [part, options] of Object.entries(CHOICES)) assert.equal(Object.keys(options)[0], STANDARD[part]);
});
