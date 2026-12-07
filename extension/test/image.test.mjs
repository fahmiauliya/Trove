import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureSettled, isFlat, nearlySame, retakeShot, TALL_FLAT } from '../lib/image.js';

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

test('isFlat, tall picture: sparse white type on black (Time Re:imagined, ~0.6 %) is a page, not a blank', () => {
  // A 480 × 300 stand-in: a title and two thin lines of type, 0.6 % of the pixels.
  const data = pixels([0, 0, 0], (x, y) => {
    if (y >= 130 && y < 138 && x >= 150 && x < 300 && x % 2 === 0) return [255, 255, 255]; // title, 600 px
    if (y >= 160 && y < 162 && x >= 190 && x < 290 && x % 2 === 0) return [180, 180, 180]; // tag line, 100 px
    if (y >= 260 && y < 264 && x >= 215 && x < 265 && x % 2 === 0) return [255, 255, 255]; // logo, 100 px
    return null;
  });
  assert.equal(isFlat(data), true, 'the screenshot rule (99 %) calls it blank');
  assert.equal(isFlat(data, TALL_FLAT), false, 'the tall picture rule (99.7 %) keeps it');
});

test('isFlat, tall picture: a loading screen (a 0.1 % logo on one colour) is still blank', () => {
  const data = pixels([12, 12, 12], (x, y) => (x >= 230 && x < 250 && y >= 145 && y < 152 ? [255, 255, 255] : null));
  assert.equal(isFlat(data, TALL_FLAT), true);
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

test('tallFrames: frames two thirds of a screen apart (a third overlaps), as the backfill takes them', async () => {
  const { tallFrames, tallPageHeight } = await import('../lib/image.js');
  assert.equal(tallPageHeight(1440), 2160);
  assert.deepEqual(tallFrames(10000, 900, 1440), { targets: [0, 600, 1200, 1800], height: 2160, step: 600 });
  // A smaller window needs more frames; the picture keeps the 2:3 shape.
  assert.deepEqual(tallFrames(10000, 700, 1280), { targets: [0, 467, 934, 1401], height: 1920, step: 467 });
});

test('tallFrames: a shorter page gives the whole page, the last frame at its end', async () => {
  const { tallFrames } = await import('../lib/image.js');
  assert.deepEqual(tallFrames(2000, 900, 1440), { targets: [0, 600, 1100], height: 2000, step: 600 });
  assert.deepEqual(tallFrames(900, 900, 1440), { targets: [0], height: 900, step: 600 });
});

test('tallLayout: with joins, each later frame is drawn from its join down', async () => {
  const { tallLayout } = await import('../lib/image.js');
  // Frames at 0, 600, 1200: frame 1 takes over at row 700 (100 rows into it, under a
  // nav that stayed put), frame 2 at row 1250.
  const L = tallLayout({ frames: [{ y: 0 }, { y: 600 }, { y: 1200 }], viewW: 1440, viewH: 900, dpr: 2, height: 2100, joins: [null, 700, 1250] });
  assert.deepEqual(L.ops.map((o) => [o.sy, o.sh, o.dy, o.dh]), [
    [0, 1800, 0, 600],
    [200, 1600, 467, 533],
    [100, 1700, 833, 567],
  ]);
});

test('frameSpans: the rows each frame part covers, the container box in the first frame too', async () => {
  const { frameSpans } = await import('../lib/image.js');
  assert.deepEqual(frameSpans([{ y: 0 }, { y: 600 }], { viewW: 1440, viewH: 900 }), [[0, 900], [600, 1500]]);
  const box = { x: 150, y: 70, w: 1140, h: 800 };
  assert.deepEqual(frameSpans([{ y: 0 }, { y: 533 }], { viewW: 1440, viewH: 900, box }), [[70, 870], [603, 1403]]);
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

// A test picture: `w` wide, built from bands [{ h, colour, draw? }] where draw(x, yInBand)
// returns a colour for that pixel (content) or nothing (the band's colour).
const { flatRows, trimPlan, trimPlanAt, applyTrim, edgeColour } = await import('../lib/image.js');
function bands(w, list) {
  const h = list.reduce((n, b) => n + b.h, 0);
  const px = new Uint8ClampedArray(w * h * 4);
  let y0 = 0;
  for (const b of list) {
    for (let y = 0; y < b.h; y += 1)
      for (let x = 0; x < w; x += 1) {
        const c = b.draw?.(x, y) || b.colour;
        px.set([...c, 255], ((y0 + y) * w + x) * 4);
      }
    y0 += b.h;
  }
  return { px, h };
}
const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];
const busy = (x, y) => ((x * 7 + y * 13) % 5 === 0 ? [20, 40, 60] : undefined); // text-like

test('flatRows: one colour is flat, a row through text, a 1 px line or a lone dot is not', () => {
  const w = 40;
  const { px, h } = bands(w, [
    { h: 2, colour: WHITE },
    { h: 1, colour: WHITE, draw: busy },
    { h: 1, colour: WHITE, draw: (x) => (x === 20 ? [200, 200, 200] : undefined) }, // a lone dot
    { h: 1, colour: [238, 238, 238] }, // a thin grey line, flat on its own
    { h: 1, colour: [254, 255, 254] }, // within the tolerance of 2
  ]);
  const rows = flatRows(px, w, h);
  assert.deepEqual([...rows].map((r) => (r < 0 ? 'x' : r.toString(16))), ['ffffff', 'ffffff', 'x', 'x', 'eeeeee', 'fefffe']);
});

test('trimPlan: the first screen is kept even when it is empty', () => {
  const rows = new Int32Array(2000).fill(0xffffff);
  const p = trimPlan(rows, { want: 1440, keep: 600, minRun: 300, leave: 40 });
  assert.deepEqual(p.segments, [[0, 620]]); // the first 600 and 20 rows of the run, then the run ends the source
  assert.equal(p.cuts, 1);
});

test('trimPlan: a long flat run below the first screen is cut, leaving 40 rows across the join', () => {
  const rows = new Int32Array(3000).fill(-1);
  rows.fill(0x000000, 800, 1600); // 800 rows of black
  const p = trimPlan(rows, { want: 1440, keep: 600, minRun: 300, leave: 40 });
  assert.deepEqual(p.segments, [[0, 820], [1580, 2200]]);
  assert.equal(p.height, 1440);
  assert.equal(p.cut, 760);
});

test('trimPlan: a short run, or a run of changing colours, is kept', () => {
  const rows = new Int32Array(2000).fill(-1);
  rows.fill(0xffffff, 700, 950); // 250 rows: under minRun
  for (let y = 1100; y < 1700; y += 1) rows[y] = ((y - 1100) * 0x010101) & 0xffffff; // a gradient
  const p = trimPlan(rows, { want: 1440, keep: 600, minRun: 300, leave: 40 });
  assert.deepEqual(p.segments, [[0, 1440]]);
  assert.equal(p.cuts, 0);
});

test('trimPlan: a sparse design (a lone line every 100 rows) is never cut', () => {
  const w = 60;
  const { px, h } = bands(w, [{ h: 2400, colour: BLACK, draw: (x, y) => (y % 100 === 0 && x > 10 && x < 20 ? [90, 90, 90] : undefined) }]);
  const p = trimPlanAt(flatRows(px, w, h), 2 / 3, 1440);
  assert.equal(p.cuts, 0);
});

test('trimPlanAt: the owner rule in page px, at the picture scale (960 for a 1440 window)', () => {
  const rows = new Int32Array(1440 * 2).fill(-1);
  rows.fill(0x123456, 700, 1100); // 400 rows = 600 page px: over 450
  const p = trimPlanAt(rows, 2 / 3, 1440);
  assert.deepEqual(p.segments, [[0, 720], [1080, 1800]]);
  rows.fill(-1);
  rows.fill(0x123456, 700, 980); // 280 rows = 420 page px: kept
  assert.equal(trimPlanAt(rows, 2 / 3, 1440).cuts, 0);
});

test('applyTrim and edgeColour: the kept rows stacked, and the bottom colour', () => {
  const w = 4;
  const { px } = bands(w, [{ h: 3, colour: [10, 20, 30] }, { h: 5, colour: WHITE }, { h: 9, colour: [1, 2, 3] }]);
  const out = applyTrim(px, w, [[0, 3], [8, 17]]);
  assert.equal(out.height, 12);
  assert.deepEqual([...out.rgba.subarray(0, 4)], [10, 20, 30, 255]);
  assert.deepEqual([...out.rgba.subarray(3 * w * 4, 3 * w * 4 + 4)], [1, 2, 3, 255]);
  assert.equal(edgeColour(out.rgba, w, out.height), '#010203');
  const { px: mixed, h } = bands(w, [{ h: 8, colour: [250, 0, 0], draw: (x) => (x === 0 ? [0, 0, 255] : undefined) }]);
  assert.equal(edgeColour(mixed, w, h), '#fa0000'); // the median ignores a stray column
});

test('cutAtJump: a picture whose joins agree nowhere ends at the first join', async () => {
  const { cutAtJump } = await import('../lib/image.js');
  // Linear, Stripe: every join agrees (diff about 0): all frames, the full height.
  assert.deepEqual(cutAtJump([0, 0.2, 0.3, 0], [null, 685, 1222, 1806], 2160), { keep: 4, height: 2160, cut: null });
  // Active Theory (a WebGL scene that doesn't move with the scroll): no join agrees, so
  // the first screen only, up to where frame 2 would have taken over.
  assert.deepEqual(cutAtJump([0, 10.8, 12.9, 12.8], [null, 892, 1476, 1955], 2160), { keep: 1, height: 892, cut: 892 });
  // One join that jumps among joins that agree (Linear right after load: an animation
  // caught mid-way) keeps every frame.
  assert.deepEqual(cutAtJump([0, 8.9, 1.2, 0], [null, 558, 1091, 1624], 2160), { keep: 4, height: 2160, cut: null });
  // A join with no overlap to compare (null) counts for neither.
  assert.deepEqual(cutAtJump([0, null], [null, 900], 1500), { keep: 2, height: 1500, cut: null });
  assert.deepEqual(cutAtJump([0, 9, null], [null, 600, 1200], 1500), { keep: 1, height: 600, cut: 600 });
  // One frame: nothing to join.
  assert.deepEqual(cutAtJump([0], [null], 800), { keep: 1, height: 800, cut: null });
});
