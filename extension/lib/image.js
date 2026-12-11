import { bestJoin, joinWindow, JUMP, repeatAtJoin, stuckTiles, toGrey } from './seams.js';

// The screenshot as a preview like the ones `npm run previews` makes:
// 480 × 300 (16:10) WebP at quality 0.7. The capture is cropped to 16:10 from the
// top (the first screen of the page), centred sideways, then scaled down.

export const PREVIEW = { width: 480, height: 300, quality: 0.7 };
// The tall capture: the top of the page as one continuous picture in the card's 2:3
// shape, 1440 × 2160 CSS px of page stored as 960 × 1440 WebP at quality 0.75. A
// shorter page gives the whole page, as tall as it is.
export const TALL = { width: 960, height: 1440, quality: 0.75 };
// How much of the page the tall picture holds, in CSS px, for a window `viewW` wide.
export const tallPageHeight = (viewW) => Math.round((viewW * TALL.height) / TALL.width);

// Where to scroll for each frame of a stitched tall capture: two thirds of a screen at
// a time from the top until `tallPageHeight` (or the end of the page) is covered, as
// the backfill does. The last third of each frame overlaps the next one, and the join
// goes where both agree (frameJoins), under anything that stayed put in the window.
// The last frame stops at the end of the page. Returns { targets, height, step } with
// `height` the CSS px of page the picture will hold.
export const frameStep = (viewH) => Math.round((viewH * 2) / 3);
export function tallFrames(pageH, viewH, viewW) {
  const height = Math.min(pageH, tallPageHeight(viewW));
  const maxScroll = Math.max(0, pageH - viewH);
  const step = frameStep(viewH);
  const targets = [];
  for (let y = 0; ; y += step) {
    targets.push(Math.min(y, maxScroll));
    if (y + viewH >= height || y >= maxScroll) break;
  }
  return { targets: [...new Set(targets)], height, step };
}

// Where each frame goes in the tall picture. `frames` are [{ y }]: how far the page
// (or its container) was scrolled for that frame, in CSS px; the frames' pixels are
// `dpr` times the window's `viewW` × `viewH`. The first frame is drawn whole, fixed
// headers and all. With a `box` (the scrolling container's place in the window, see
// scrollerBox in page.js) the later frames give only that box, since what is around it
// doesn't move; without one they are drawn whole. Frames are drawn in order, each over
// the one before from its join down: `joins[k]` is the row (CSS px of the picture)
// where frame k takes over (see frameJoins); without joins a frame is drawn from its
// top. Returns { width, height, ops: [{ k, sx, sy, sw, sh, dx, dy, dw, dh }] } for
// drawImage(frame k, …).
export function tallLayout({ frames, viewW, viewH, dpr = 1, box = null, height, joins = [] }) {
  const s = TALL.width / viewW;
  const y0 = frames[0]?.y || 0;
  const ops = frames.map((f, k) => {
    const r = k === 0 || !box ? { x: 0, y: 0, w: viewW, h: viewH } : box;
    const shift = k === 0 ? 0 : f.y - y0;
    const top = r.y + shift; // the picture row of the frame's first row
    const cut = k > 0 && joins[k] != null ? Math.max(0, Math.min(r.h, Math.round(joins[k] - top))) : 0;
    return {
      k,
      sx: Math.round(r.x * dpr),
      sy: Math.round((r.y + cut) * dpr),
      sw: Math.round(r.w * dpr),
      sh: Math.round((r.h - cut) * dpr),
      dx: Math.round(r.x * s),
      dy: Math.round((top + cut) * s),
      dw: Math.round(r.w * s),
      dh: Math.round((r.h - cut) * s),
    };
  });
  return { width: TALL.width, height: Math.round(height * s), ops };
}

// The rows of the picture (CSS px) each frame's part covers: [top, bottom). The part is
// the container's box (the whole window without one), in the first frame too: what
// is around a container is no page.
export function frameSpans(frames, { viewW, viewH, box = null }) {
  const r = box || { x: 0, y: 0, w: viewW, h: viewH };
  const y0 = frames[0]?.y || 0;
  return frames.map((f) => [r.y + f.y - y0, r.y + f.y - y0 + r.h]);
}

// A part of a bitmap as grey bytes, `outW` × `outH` (see toGrey in seams.js).
function greyOf(bitmap, sx, sy, sw, sh, outW, outH) {
  const c = new OffscreenCanvas(Math.max(1, outW), Math.max(1, outH));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bitmap, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return toGrey(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
}

// Where each frame takes over from the one before, as the backfill does: inside their
// overlap, under anything that stayed put in the window between them (stuckTiles: a
// nav drawn in a canvas, which hideFixed can't hide), on the row where both frames
// agree best (bestJoin). Returns { joins: [row | null], diffs, stuck: [window points] }.
export function frameJoins(bitmaps, frames, { viewW, viewH, dpr, box = null }) {
  const spans = frameSpans(frames, { viewW, viewH, box });
  const r = box || { x: 0, y: 0, w: viewW, h: viewH };
  const Q = 4; // the stuck check works at a quarter of the CSS px
  const quarter = (k) => greyOf(bitmaps[k], r.x * dpr, r.y * dpr, r.w * dpr, r.h * dpr, Math.round(r.w / Q), Math.round(r.h / Q));
  const joins = [null];
  const diffs = [0];
  const stuck = [];
  let prevQ = frames.length > 1 ? quarter(0) : null;
  for (let k = 1; k < frames.length; k += 1) {
    const curQ = quarter(k);
    const tiles = stuckTiles(prevQ, curQ, Math.round(r.w / Q), Math.round(r.h / Q));
    prevQ = curQ;
    for (const t of tiles) stuck.push({ x: r.x + (t.x + t.w / 2) * Q, y: r.y + (t.y + t.h / 2) * Q });
    // In CSS px from the top of the frame's part (the box).
    const inFrame = tiles.map((t) => ({ y: t.y * Q, h: t.h * Q }));
    const win = joinWindow({ prev: spans[k - 1], cur: spans[k], after: joins[k - 1] ?? -Infinity, stuck: inFrame });
    const n = win.hi - win.lo;
    if (n < 24) {
      joins.push(win.lo);
      diffs.push(null);
      continue;
    }
    // The overlap rows of both frames, one grey row per CSS px, an eighth as wide.
    const rows = (j) => greyOf(bitmaps[j], r.x * dpr, (r.y + win.lo - spans[j][0]) * dpr, r.w * dpr, n * dpr, Math.round(r.w / 8), n);
    const best = bestJoin(rows(k - 1), rows(k), Math.round(r.w / 8), n);
    joins.push(win.lo + best.row);
    diffs.push(best.diff);
  }
  return { joins, diffs, stuck };
}

// How many frames to keep and how tall the picture is (CSS px). When no join agrees
// anywhere (every bestJoin diff at or over JUMP), the page is a scene that doesn't
// scroll with it (Active Theory's WebGL) and every join would show as a seam: the
// picture ends at the first join, the first screen. One join that jumps among joins
// that agree (an animation caught mid-way) keeps all the frames: one seam costs less
// than the rest of the page.
export function cutAtJump(diffs, joins, height) {
  const known = diffs.filter((d, i) => i > 0 && d != null);
  if (!known.length || known.some((d) => d < JUMP)) return { keep: diffs.length, height, cut: null };
  return { keep: 1, height: Math.min(height, joins[1]), cut: joins[1] };
}

// The seam check over every join, as the backfill does: { stuck: [window points of
// things that stayed put], repeats: [joins under which a block shows twice], jumps:
// [joins where the frames agreed nowhere: an offset or a brightness jump], faults }.
export function seamFaults(source, { viewW, height, joins, diffs, stuck }) {
  const Q = 4;
  const w = Math.round(viewW / Q);
  const h = Math.round(height / Q);
  const all = greyOf(source, 0, 0, source.width, source.height, w, h);
  const repeats = [];
  const jumps = [];
  for (let k = 1; k < joins.length; k += 1) {
    const at = joins[k];
    if (at == null || at >= height) continue;
    if (repeatAtJoin(all, w, h, Math.round(at / Q)) >= 0) repeats.push(at);
    if (diffs[k] != null && diffs[k] >= JUMP) jumps.push(at);
  }
  return { stuck, repeats, jumps, faults: (stuck.length ? 1 : 0) + repeats.length + jumps.length };
}

// The frames (PNG data URLs from captureVisibleTab) stitched into the tall picture on an
// OffscreenCanvas (it runs in the background service worker too). `height` is the CSS
// px of page the frames cover, which can be more than the picture holds: long runs of
// one flat colour below the first screen are cut out (trimPlan) and the page under
// them moves up. Around a container, the rows under the first screen take the colour
// of the first frame's bottom-left corner. Frames overlap and are joined where both
// agree (frameJoins), and every join is checked (seamFaults). Returns { base64,
// dataUrl, size, flat, band, edge, trimmed, more, w, h, seams, joins }: `more` says the
// picture is short of 1440 rows after a cut, so more of the page would fill it.
export async function stitchTall(allFrames, { viewW, viewH, box = null, height: wanted }) {
  const bitmaps = await Promise.all(allFrames.map(async (f) => createImageBitmap(await (await fetch(f.png)).blob())));
  const dpr = bitmaps[0].width / viewW;
  const scale = TALL.width / viewW;
  const seam = frameJoins(bitmaps, allFrames, { viewW, viewH, dpr, box });
  // A join where the two frames agree nowhere would show (an offset, a jump in tone):
  // the picture ends at the first join instead (cutAtJump).
  const jump = cutAtJump(seam.diffs, seam.joins, wanted);
  const allDiffs = seam.diffs.slice(1).map((d) => (d == null ? null : Math.round(d * 10) / 10));
  const { keep, height } = jump;
  const frames = allFrames.slice(0, keep);
  seam.joins = seam.joins.slice(0, keep);
  seam.diffs = seam.diffs.slice(0, keep);
  const plan = tallLayout({ frames, viewW, viewH, dpr, box, height, joins: seam.joins });
  const source = new OffscreenCanvas(plan.width, plan.height);
  const ctx = source.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (box) {
    ctx.drawImage(bitmaps[0], 1, bitmaps[0].height - 2, 1, 1, 0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
  } else ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, plan.width, plan.height);
  for (const op of plan.ops) ctx.drawImage(bitmaps[op.k], op.sx, op.sy, op.sw, op.sh, op.dx, op.dy, op.dw, op.dh);
  for (const b of bitmaps) b.close();
  const seams = frames.length > 1 ? seamFaults(source, { viewW, height, ...seam }) : { stuck: [], repeats: [], jumps: [], faults: 0 };

  const all = ctx.getImageData(0, 0, plan.width, plan.height).data;
  const cut = trimPlanAt(flatRows(all, plan.width, plan.height), scale, TALL.height);
  const outH = cut.height;
  const canvas = new OffscreenCanvas(plan.width, outH);
  const out = canvas.getContext('2d');
  let at = 0;
  for (const [from, to] of cut.segments) {
    out.drawImage(source, 0, from, plan.width, to - from, 0, at, plan.width, to - from);
    at += to - from;
  }
  const pixels = out.getImageData(0, 0, plan.width, outH).data;
  const flat = isFlat(pixels, TALL_FLAT);
  const band = emptyBand(pixels, plan.width, outH);
  const edge = edgeColour(pixels, plan.width, outH);
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: TALL.quality });
  if (blob.type !== 'image/webp') throw new Error('This browser could not encode WebP.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const base64 = btoa(bin);
  return {
    base64,
    dataUrl: `data:image/webp;base64,${base64}`,
    size: blob.size,
    flat,
    band,
    edge,
    trimmed: cut.cuts > 0,
    more: cut.cuts > 0 && outH < TALL.height,
    w: plan.width,
    h: outH,
    seams,
    // Where the picture ended at a jump (null when it didn't): the caller retakes once,
    // since a fade-in still running can make one take jump where the next agrees.
    jumpCut: jump.cut,
    joins: seam.joins.slice(1),
    diffs: allDiffs, // every join's, those past a jump cut too
  };
}

export function coverCrop(srcW, srcH, outW = PREVIEW.width, outH = PREVIEW.height) {
  const want = outW / outH;
  if (srcW / srcH > want) {
    const w = Math.round(srcH * want);
    return { sx: Math.round((srcW - w) / 2), sy: 0, sw: w, sh: srcH };
  }
  return { sx: 0, sy: 0, sw: srcW, sh: Math.round(srcW / want) };
}

// Returns { base64, dataUrl, size, flat, sig, edge } (flat: see isFlat below; sig: see nearlySame;
// edge: the colour along its bottom, see edgeColour). A <canvas> and
// toDataURL give the bytes directly; reading back a Blob (OffscreenCanvas.convertToBlob + arrayBuffer) can
// stall while the popup opens.
export async function screenshotToWebp(pngDataUrl, opts = PREVIEW) {
  const img = new Image();
  img.src = pngDataUrl;
  await img.decode();
  const { sx, sy, sw, sh } = coverCrop(img.naturalWidth, img.naturalHeight, opts.width, opts.height);
  const canvas = document.createElement('canvas');
  canvas.width = opts.width;
  canvas.height = opts.height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, opts.width, opts.height);
  const pixels = ctx.getImageData(0, 0, opts.width, opts.height).data;
  const flat = isFlat(pixels);
  const edge = edgeColour(pixels, opts.width, opts.height);
  const small = document.createElement('canvas');
  small.width = 32;
  small.height = 20;
  const sctx = small.getContext('2d');
  sctx.drawImage(canvas, 0, 0, 32, 20);
  const sig = signature(sctx.getImageData(0, 0, 32, 20).data);
  const dataUrl = canvas.toDataURL('image/webp', opts.quality);
  if (!dataUrl.startsWith('data:image/webp')) throw new Error('This browser could not encode WebP.');
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return { base64, dataUrl, flat, sig, edge, size: Math.floor((base64.length * 3) / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0) };
}

// The popup's picture of a capture (Extension v3): the whole width, scaled to `width`
// px (2 × the 340px card), height kept, so nothing is cut at the sides. The saved
// preview (screenshotToWebp) is still cropped to 480 × 300 for the site's cards.
export async function fullWidthView(pngDataUrl, { width = 680, quality = 0.8 } = {}) {
  const img = new Image();
  img.src = pngDataUrl;
  await img.decode();
  const w = Math.min(width, img.naturalWidth);
  const h = Math.max(1, Math.round((img.naturalHeight * w) / img.naturalWidth));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/webp', quality);
}

// A 32 × 20 grey thumbnail of a capture, as an array of 0–255 values.
export function signature(rgba) {
  const out = [];
  for (let i = 0; i < rgba.length; i += 4) out.push(Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]));
  return out;
}

// Two captures that look almost the same (a page drawn on a canvas that doesn't move
// while it scrolls, a fixed full-screen hero): the average difference of their grey
// thumbnails is under `limit` (0–255). Measured on real pages: a fixed canvas differs
// by 0 to 1.1 (Kode Immersive, LobeHub Icons, Variant), while light, sparse pages that
// do scroll differ by only 2.3 to 5.2 (Lightfield, Firecrawl, Black Algo, Anime.js),
// so the limit sits at 2.
export function nearlySame(a, b, limit = 2) {
  if (!a || !b || a.length !== b.length || !a.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i += 1) d += Math.abs(a[i] - b[i]);
  return d / a.length < limit;
}

// A loading screen is one colour with maybe a small logo on it. `isFlat` takes RGBA
// pixels (ImageData.data) and says whether at least `share` of them sit within
// `tolerance` (per channel) of the most common colour. Measured on the previews in
// public/previews: Immersive Garden's loading screen is 99.9 %, its pale home page
// 95 %, and the sparsest real page (Time Re:imagined, white type on black) 98.4 %.
export const FLAT = { share: 0.99, tolerance: 8 };
// The tall picture is twice as wide, so thin type covers a smaller share of it: Time
// Re:imagined's dark lobby is 99.2 % one colour at 960 px and was turned away as blank.
// A loading screen is still well above this (Immersive Garden's: 99.9 %); none of the
// 88 tall pictures in public/previews comes near it.
export const TALL_FLAT = { share: 0.997, tolerance: 8 };

export function isFlat(rgba, opts = FLAT) {
  const { share = FLAT.share, tolerance = FLAT.tolerance } = opts;
  const n = Math.floor(rgba.length / 4);
  if (!n) return false;
  // Most common colour, in 32 levels per channel; its average is the reference.
  const bins = new Map();
  for (let i = 0; i < n * 4; i += 4) {
    const k = ((rgba[i] >> 3) << 10) | ((rgba[i + 1] >> 3) << 5) | (rgba[i + 2] >> 3);
    const b = bins.get(k);
    if (b) {
      b.n += 1;
      b.r += rgba[i];
      b.g += rgba[i + 1];
      b.b += rgba[i + 2];
    } else bins.set(k, { n: 1, r: rgba[i], g: rgba[i + 1], b: rgba[i + 2] });
  }
  let top = null;
  for (const b of bins.values()) if (!top || b.n > top.n) top = b;
  const ref = [top.r / top.n, top.g / top.n, top.b / top.n];
  let near = 0;
  for (let i = 0; i < n * 4; i += 4) {
    if (Math.abs(rgba[i] - ref[0]) <= tolerance && Math.abs(rgba[i + 1] - ref[1]) <= tolerance && Math.abs(rgba[i + 2] - ref[2]) <= tolerance) near += 1;
  }
  return near / n >= share;
}

// The Retake button: one fresh capture, with the same flat check. Returns { shot, flat };
// when it is still flat the caller keeps the note up.
export function retakeShot(capture) {
  return captureSettled(capture, { tries: 1 }).then(({ shot, flat }) => ({ shot, flat }));
}

// Takes the screenshot again while it comes back flat (the page is still loading):
// up to `tries` captures, `delay` ms apart. `capture` resolves to a shot with a `flat`
// flag. Returns { shot, flat, tries }; when every try was flat, the last shot is kept.
export async function captureSettled(capture, { tries = 3, delay = 1500, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let shot = null;
  for (let i = 1; i <= tries; i += 1) {
    if (i > 1) await wait(delay);
    shot = await capture();
    if (!shot.flat) return { shot, flat: false, tries: i };
  }
  return { shot, flat: true, tries };
}

// The longest run of near-flat rows in a picture (RGBA pixels, `width` × `height`): a
// part of the page that had not drawn yet (scroll-triggered content, lazy images).
// A row is flat when nearly all of it is within `tolerance` of its middle pixel.
// Returns { start, rows, share, empty }: where the run starts, how many rows, its share
// of the picture's height, and whether that is more than `limit`.
export function emptyBand(rgba, width, height, { tolerance = 10, limit = 0.25 } = {}) {
  let best = { start: 0, rows: 0 };
  let run = 0;
  const step = Math.max(1, Math.floor(width / 120));
  for (let y = 0; y < height; y += 1) {
    const row = y * width * 4;
    const m = row + Math.floor(width / 2) * 4;
    let off = 0;
    let n = 0;
    for (let x = 0; x < width; x += step) {
      const i = row + x * 4;
      n += 1;
      if (Math.abs(rgba[i] - rgba[m]) > tolerance || Math.abs(rgba[i + 1] - rgba[m + 1]) > tolerance || Math.abs(rgba[i + 2] - rgba[m + 2]) > tolerance) off += 1;
    }
    if (off / n <= 0.02) {
      run += 1;
      if (run > best.rows) best = { start: y - run + 1, rows: run };
    } else run = 0;
  }
  const share = height ? best.rows / height : 0;
  return { ...best, share, empty: share > limit };
}

// ---- cutting out empty bands -----------------------------------------------------
// The owner's rule: no wasted space in the tall picture. Below the first screen
// (which is always kept as it is), a run of rows that are one flat colour and taller
// than `minRun` is cut out, leaving `leave` of it (half above the join, half below)
// so the join doesn't look abrupt, and more of the page fills the picture. In CSS px
// of page; scale them to the picture (× TALL.width / window width).
export const TRIM = { keep: 900, minRun: 450, leave: 60, tolerance: 2 };

// Each row's colour when the whole row is one colour, else -1: every pixel within
// `tolerance` (per channel) of the row's first pixel. Strict on purpose: a row through
// small text, a thin line or a lone object is not flat, so sparse designs keep their
// space; only empty paint is cut. Returns an Int32Array of packed 0xRRGGBB.
export function flatRows(rgba, width, height, { tolerance = TRIM.tolerance } = {}) {
  const out = new Int32Array(height);
  for (let y = 0; y < height; y += 1) {
    const row = y * width * 4;
    const r = rgba[row];
    const g = rgba[row + 1];
    const b = rgba[row + 2];
    let flat = true;
    for (let i = row + 4, end = row + width * 4; i < end; i += 4) {
      if (Math.abs(rgba[i] - r) > tolerance || Math.abs(rgba[i + 1] - g) > tolerance || Math.abs(rgba[i + 2] - b) > tolerance) {
        flat = false;
        break;
      }
    }
    out[y] = flat ? (r << 16) | (g << 8) | b : -1;
  }
  return out;
}

const near = (a, b, t) => Math.abs((a >> 16) - (b >> 16)) <= t && Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) <= t && Math.abs((a & 255) - (b & 255)) <= t;

// What to keep of a stitched source picture (rows from flatRows) so the picture is
// `want` rows tall: runs of one flat colour (each row within `tolerance` of the run's
// first row) that start below `keep` and are longer than `minRun` lose all but
// `leave` rows. All in the picture's rows. Returns { segments: [[from, to]] (source
// rows, `to` exclusive, in order), height, cuts, cut } with `height` at most `want`.
// A run that reaches the end of the source is cut too: more source may follow it.
export function trimPlan(rows, { want, keep, minRun, leave, tolerance = TRIM.tolerance }) {
  const total = rows.length;
  const drops = [];
  let y = Math.max(0, Math.round(keep));
  while (y < total) {
    if (rows[y] < 0) {
      y += 1;
      continue;
    }
    let end = y + 1;
    while (end < total && rows[end] >= 0 && near(rows[end], rows[y], tolerance)) end += 1;
    if (end - y > minRun) {
      const half = Math.round(leave / 2);
      drops.push([y + half, end === total ? total : end - half]);
    }
    y = end;
  }
  const segments = [];
  let at = 0;
  let height = 0;
  for (const [from, to] of [...drops, [total, total]]) {
    if (from > at && height < want) {
      const take = Math.min(from - at, want - height);
      segments.push([at, at + take]);
      height += take;
    }
    at = to;
  }
  const cut = drops.reduce((n, [a, b]) => n + (b - a), 0);
  return { segments, height, cuts: drops.length, cut };
}

// The plan in page px for a picture `scale` × the page (TALL.width / window width).
export function trimPlanAt(rows, scale, want) {
  return trimPlan(rows, { want, keep: TRIM.keep * scale, minRun: TRIM.minRun * scale, leave: TRIM.leave * scale });
}

// The kept rows of `rgba` (width × any height) one under the other.
export function applyTrim(rgba, width, segments) {
  const rowBytes = width * 4;
  const height = segments.reduce((n, [a, b]) => n + (b - a), 0);
  const out = new Uint8ClampedArray(height * rowBytes);
  let at = 0;
  for (const [a, b] of segments) {
    out.set(rgba.subarray(a * rowBytes, b * rowBytes), at);
    at += (b - a) * rowBytes;
  }
  return { rgba: out, height };
}

// The colour along the bottom edge of a picture: the median of each channel over its
// last `rows` rows, as #rrggbb. A card shorter than its picture's slot fills the rest
// with it.
export function edgeColour(rgba, width, height, rows = 8) {
  const from = Math.max(0, height - rows);
  const ch = [[], [], []];
  for (let i = from * width * 4; i < height * width * 4; i += 4) {
    ch[0].push(rgba[i]);
    ch[1].push(rgba[i + 1]);
    ch[2].push(rgba[i + 2]);
  }
  if (!ch[0].length) return '#ffffff';
  const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  return `#${ch.map((a) => med(a).toString(16).padStart(2, '0')).join('')}`;
}
