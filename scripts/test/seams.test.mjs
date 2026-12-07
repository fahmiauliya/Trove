import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestJoin, joinWindow, JUMP, repeatAtJoin, stuckTiles } from '../lib/seams.mjs';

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

test('bestJoin: the join goes through the rows both frames agree on', () => {
  const w = 40, n = 120;
  const page = (x, y) => ((Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663)) >>> 0) % 251;
  const a = new Uint8Array(w * n), b = new Uint8Array(w * n);
  for (let y = 0; y < n; y += 1) for (let x = 0; x < w; x += 1) {
    a[y * w + x] = page(x, y);
    // A block from row 50 down was scaled/moved between the two frames.
    b[y * w + x] = y >= 50 ? page(x + 3, y + 2) : page(x, y);
  }
  const j = bestJoin(a, b, w, n);
  assert.ok(j.row < 50 - 4, `row ${j.row}`);
  assert.ok(j.diff < 1);
});

test('bestJoin: no agreeing row is a jump (tone shift across the whole overlap)', () => {
  const w = 20, n = 60;
  const a = new Uint8Array(w * n).fill(180), b = new Uint8Array(w * n).fill(170);
  const j = bestJoin(a, b, w, n);
  assert.ok(j.diff >= JUMP);
  assert.equal(j.row, 30);
});

// Frames 600 rows apart in a 900-row window: frame 0 covers [0, 900), frame 1 [600, 1500).
const prev = [0, 900];
const cur = [600, 1500];

test('joinWindow: nothing stuck, the join goes anywhere in the overlap', () => {
  assert.deepEqual(joinWindow({ prev, cur }), { lo: 600, hi: 900 });
  // At least 8 rows under the join before.
  assert.deepEqual(joinWindow({ prev, cur, after: 640 }), { lo: 648, hi: 900 });
});

test('joinWindow: a nav that stayed put at the top (drawn in a canvas) is left under the join, so it shows once', () => {
  // Active Theory: "WORK — CONTACT" in the top 80 rows of every frame.
  assert.deepEqual(joinWindow({ prev, cur, stuck: [{ y: 16, h: 64 }] }), { lo: 684, hi: 900 });
});

test('joinWindow: a chat button stuck at the bottom keeps the join above it', () => {
  assert.deepEqual(joinWindow({ prev, cur, stuck: [{ y: 820, h: 48 }] }), { lo: 600, hi: 816 });
});

test('joinWindow: stuck things that leave no room put the join under the top one', () => {
  const w = joinWindow({ prev, cur, stuck: [{ y: 0, h: 260 }, { y: 640, h: 260 }] });
  assert.equal(w.lo, w.hi);
  assert.ok(w.lo >= 860 && w.lo <= 900, JSON.stringify(w));
});

test('bestJoin + joinWindow: overlapping frames of a page join where both agree, below a stuck nav', () => {
  // Two frames of one page 600 rows apart, a nav painted at the top of each; the first
  // frame is darker in its lowest rows (a scroll animation caught halfway), so they
  // agree best above those rows, and not inside the nav.
  const w = 24;
  const shade = (y) => 40 + ((y * 7) % 97);
  const frame = (scroll, dim) => pic(w, 900, (x, y) => (y < 80 ? 250 : Math.max(0, shade(y + scroll) - (y > 820 ? dim : 0))));
  const a = frame(0, 30);
  const b = frame(600, 0);
  const win = joinWindow({ prev, cur, stuck: [{ y: 0, h: 80 }] });
  const n = win.hi - win.lo;
  const rows = (g, top) => g.slice((win.lo - top) * w, (win.lo - top + n) * w);
  const j = bestJoin(rows(a, 0), rows(b, 600), w, n);
  const at = win.lo + j.row;
  assert.ok(at >= 684 && at < 815, `join at ${at}`);
  assert.ok(j.diff < JUMP, `they agree there (${j.diff})`);
});
