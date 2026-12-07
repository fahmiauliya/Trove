import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureSettled, isFlat, nearlySame, retakeShot } from '../lib/image.js';

const W = 480;
const H = 300;

// RGBA pixels filled with one colour, then painted by `paint(x, y)` where it returns a colour.
function pixels(base, paint = () => null) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const c = paint(x, y) || base;
      const i = (y * W + x) * 4;
      data.set([c[0], c[1], c[2], 255], i);
    }
  }
  return data;
}

test('isFlat: a single colour is flat', () => {
  assert.equal(isFlat(pixels([232, 232, 232])), true);
});

test('isFlat: a loading screen with a small logo and slight noise is flat', () => {
  const data = pixels([230, 230, 230], (x, y) => {
    if (x >= 40 && x < 110 && y >= 140 && y < 155) return [40, 40, 40]; // logo, ~0.7 %
    return (x + y) % 7 === 0 ? [236, 234, 233] : null; // compression noise
  });
  assert.equal(isFlat(data), true);
});

test('isFlat: a normal page is not flat', () => {
  // Pale background with a headline band, an image block and a gradient footer.
  const data = pixels([245, 245, 245], (x, y) => {
    if (y < 40) return [20, 20, 30];
    if (x > 260 && y > 70 && y < 230) return [(x * 3) % 256, (y * 5) % 256, 120];
    if (y > 250) return [60 + (x % 120), 80, 160];
    if (y > 120 && y < 140 && x < 220 && x % 4 < 2) return [30, 30, 30];
    return null;
  });
  assert.equal(isFlat(data), false);
});

test('isFlat: a pale, low-contrast page (about 60 % background) is not flat', () => {
  const data = pixels([226, 226, 226], (x, y) => ((x * 7 + y * 13) % 10 < 4 ? [190 + (x % 30), 190, 195] : null));
  assert.equal(isFlat(data), false);
});

test('isFlat: a dark page with only a headline and a footer logo (about 98 % background) is not flat', () => {
  const data = pixels([8, 8, 8], (x, y) => {
    if (x >= 160 && x < 320 && y >= 130 && y < 150 && x % 3 === 0) return [240, 240, 240]; // headline strokes
    if (x >= 215 && x < 265 && y >= 255 && y < 265) return [230, 230, 230]; // footer logo
    if (x >= 190 && x < 290 && y >= 165 && y < 185 && (x + y) % 4 === 0) return [120, 120, 120]; // two round buttons
    return null;
  });
  assert.equal(isFlat(data), false);
});

test('isFlat: no pixels is not flat', () => {
  assert.equal(isFlat(new Uint8ClampedArray(0)), false);
});

function fakeCapture(flags) {
  const calls = { captures: 0, waits: [] };
  const capture = async () => {
    const flat = flags[Math.min(calls.captures, flags.length - 1)];
    calls.captures += 1;
    return { id: calls.captures, flat };
  };
  const wait = async (ms) => calls.waits.push(ms);
  return { capture, wait, calls };
}

test('captureSettled: a normal first capture is kept without waiting', async () => {
  const f = fakeCapture([false]);
  const res = await captureSettled(f.capture, { wait: f.wait });
  assert.deepEqual(res, { shot: { id: 1, flat: false }, flat: false, tries: 1 });
  assert.deepEqual(f.calls.waits, []);
});

test('captureSettled: flat twice then normal keeps the third capture', async () => {
  const f = fakeCapture([true, true, false]);
  const res = await captureSettled(f.capture, { wait: f.wait });
  assert.equal(res.flat, false);
  assert.equal(res.tries, 3);
  assert.equal(res.shot.id, 3);
  assert.deepEqual(f.calls.waits, [1500, 1500]);
});

test('captureSettled: always flat stops after 3 tries, keeps the last capture and flags it for the hint', async () => {
  const f = fakeCapture([true]);
  const res = await captureSettled(f.capture, { wait: f.wait });
  assert.equal(f.calls.captures, 3);
  assert.equal(res.flat, true);
  assert.equal(res.shot.id, 3);
  assert.deepEqual(f.calls.waits, [1500, 1500]);
});

test('retakeShot: one capture; a normal page replaces the screenshot and clears the flag', async () => {
  const f = fakeCapture([false]);
  const res = await retakeShot(f.capture);
  assert.deepEqual(res, { shot: { id: 1, flat: false }, flat: false });
  assert.equal(f.calls.captures, 1);
  assert.deepEqual(f.calls.waits, []);
});

test('retakeShot: still flat takes one capture only and keeps the flag (the note stays)', async () => {
  const f = fakeCapture([true]);
  const res = await retakeShot(f.capture);
  assert.equal(res.flat, true);
  assert.equal(res.shot.id, 1);
  assert.equal(f.calls.captures, 1);
  assert.deepEqual(f.calls.waits, []);
});

// Grey thumbnails (32 × 20) for nearlySame.
const thumb = (f) => Array.from({ length: 640 }, (_, i) => f(i % 32, Math.floor(i / 32)));

test('nearlySame: the same picture, or one off by a pixel or two of noise, is the same', () => {
  const a = thumb((x, y) => (x * 7 + y * 11) % 256);
  assert.equal(nearlySame(a, a), true);
  assert.equal(nearlySame(a, a.map((v, i) => (i % 3 ? v : Math.min(255, v + 3)))), true);
});

test('nearlySame: two light, sparse parts of a page are not the same', () => {
  // White pages with a few grey lines in different places differ by about 4 on average,
  // like Firecrawl's or Lightfield's lower parts.
  const page = (rows) => thumb((x, y) => (rows.includes(y) && x > 4 && x < 28 ? 230 : 250));
  const a = page([3, 4, 9]);
  const b = page([6, 12, 15]);
  const avg = a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
  assert.ok(avg > 2 && avg < 6, `average difference ${avg}`);
  assert.equal(nearlySame(a, b), false);
});

test('nearlySame: missing or mismatched thumbnails are never the same', () => {
  assert.equal(nearlySame(null, thumb(() => 0)), false);
  assert.equal(nearlySame([], []), false);
  assert.equal(nearlySame([1, 2], [1, 2, 3]), false);
});

test('tallFrames: a long page at 1440 × 900 takes three screens for 2160 px', async () => {
  const { tallFrames, tallPageHeight } = await import('../lib/image.js');
  assert.equal(tallPageHeight(1440), 2160);
  assert.deepEqual(tallFrames(10000, 900, 1440), { targets: [0, 900, 1800], height: 2160 });
  // A smaller window needs more screens; the picture keeps the 2:3 shape.
  assert.deepEqual(tallFrames(10000, 700, 1280), { targets: [0, 700, 1400], height: 1920 });
});

test('tallFrames: a shorter page gives the whole page, the last frame at its end', async () => {
  const { tallFrames } = await import('../lib/image.js');
  assert.deepEqual(tallFrames(2000, 900, 1440), { targets: [0, 900, 1100], height: 2000 });
  assert.deepEqual(tallFrames(900, 900, 1440), { targets: [0], height: 900 });
});

test('tallLayout: three window frames at 2x stack into 960 × 1440', async () => {
  const { tallLayout } = await import('../lib/image.js');
  const L = tallLayout({ frames: [{ y: 0 }, { y: 900 }, { y: 1800 }], viewW: 1440, viewH: 900, dpr: 2, height: 2160 });
  assert.equal(L.width, 960);
  assert.equal(L.height, 1440);
  assert.deepEqual(L.ops.map((o) => [o.sx, o.sy, o.sw, o.sh, o.dx, o.dy, o.dw, o.dh]), [
    [0, 0, 2880, 1800, 0, 0, 960, 600],
    [0, 0, 2880, 1800, 0, 600, 960, 600],
    [0, 0, 2880, 1800, 0, 1200, 960, 600],
  ]);
});

test('tallLayout: the last frame stops at the end of a short page', async () => {
  const { tallLayout } = await import('../lib/image.js');
  const L = tallLayout({ frames: [{ y: 0 }, { y: 900 }, { y: 1100 }], viewW: 1440, viewH: 900, height: 2000 });
  assert.equal(L.height, 1333);
  assert.deepEqual(L.ops.map((o) => o.dy), [0, 600, 733]);
});

test('tallLayout: with a container, later frames give only its box', async () => {
  const { tallLayout } = await import('../lib/image.js');
  const box = { x: 150, y: 70, w: 1140, h: 800 };
  const L = tallLayout({ frames: [{ y: 0 }, { y: 800 }, { y: 1600 }], viewW: 1440, viewH: 900, dpr: 1, box, height: 2470 });
  assert.deepEqual(L.ops[0], { k: 0, sx: 0, sy: 0, sw: 1440, sh: 900, dx: 0, dy: 0, dw: 960, dh: 600 });
  assert.deepEqual(L.ops[1], { k: 1, sx: 150, sy: 70, sw: 1140, sh: 800, dx: 100, dy: 580, dw: 760, dh: 533 });
  assert.equal(L.ops[2].dy, 1113);
});

test('emptyBand: a picture with a blank third has an empty band, a busy one does not', async () => {
  const { emptyBand } = await import('../lib/image.js');
  const W2 = 96;
  const H2 = 144;
  const pic = (blank) => {
    const d = new Uint8ClampedArray(W2 * H2 * 4);
    for (let y = 0; y < H2; y += 1) for (let x = 0; x < W2; x += 1) {
      const i = (y * W2 + x) * 4;
      const v = blank(y) ? 245 : (x * 13 + y * 7) % 256;
      d.set([v, v, v, 255], i);
    }
    return d;
  };
  const gap = emptyBand(pic((y) => y >= 40 && y < 100), W2, H2);
  assert.deepEqual([gap.start, gap.rows, gap.empty], [40, 60, true]);
  const fine = emptyBand(pic((y) => y >= 40 && y < 60), W2, H2);
  assert.equal(fine.empty, false);
  assert.equal(emptyBand(pic(() => false), W2, H2).rows, 0);
});
