import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repeatAtJoin, stuckTiles } from '../lib/seams.mjs';

// A grey picture filled by f(x, y).
const pic = (w, h, f) => {
  const g = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) g[y * w + x] = f(x, y);
  return g;
};
// Page content: noise that never repeats, so a scrolled frame differs.
const page = (x, y) => ((Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663)) >>> 0) % 251;

test('stuckTiles: a label that stays put while the page scrolls is found', () => {
  const w = 96;
  const h = 48;
  const label = (x, y) => x >= 72 && x < 84 && y < 12 ? ((x + y) % 2 ? 0 : 255) : null; // a 12 × 12 checker, top right
  const frame = (scroll) => pic(w, h, (x, y) => label(x, y) ?? page(x, y + scroll));
  const found = stuckTiles(frame(0), frame(40), w, h);
  assert.deepEqual(found, [{ x: 72, y: 0, w: 12, h: 12 }]);
});

test('stuckTiles: a page that scrolls with nothing stuck, or did not move, finds nothing', () => {
  const w = 96;
  const h = 48;
  assert.deepEqual(stuckTiles(pic(w, h, (x, y) => page(x, y)), pic(w, h, (x, y) => page(x, y + 40)), w, h), []);
  const same = pic(w, h, (x, y) => page(x, y));
  assert.deepEqual(stuckTiles(same, same, w, h), []);
});

test('stuckTiles: a flat area that matches is not counted (no detail)', () => {
  const w = 96;
  const h = 48;
  const a = pic(w, h, (x, y) => (y < 12 ? 240 : page(x, y)));
  const b = pic(w, h, (x, y) => (y < 12 ? 240 : page(x, y + 30)));
  assert.deepEqual(stuckTiles(a, b, w, h), []);
});

test('repeatAtJoin: a block that shows again under the join is found', () => {
  const w = 60;
  const h = 200;
  // Rows 100–115 under the join repeat rows 60–75.
  const g = pic(w, h, (x, y) => (y >= 100 && y < 116 ? page(x, y - 40) : page(x, y)));
  assert.equal(repeatAtJoin(g, w, h, 100), 60);
});

test('repeatAtJoin: continuous content, or a flat strip, is fine', () => {
  const w = 60;
  const h = 200;
  assert.equal(repeatAtJoin(pic(w, h, (x, y) => page(x, y)), w, h, 100), -1);
  assert.equal(repeatAtJoin(pic(w, h, (x, y) => (y >= 100 && y < 116 ? 250 : page(x, y))), w, h, 100), -1);
});
