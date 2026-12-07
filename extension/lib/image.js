// The screenshot as a preview like the ones `npm run previews` makes:
// 480 × 300 (16:10) WebP at quality 0.7. The capture is cropped to 16:10 from the
// top (the first screen of the page), centred sideways, then scaled down.

export const PREVIEW = { width: 480, height: 300, quality: 0.7 };
// Bookmarks v2 captures (the top and two sections): 720 × 450, half of a 1440 × 900 screen.
export const SECTION = { width: 720, height: 450, quality: 0.7 };
// Where the two sections are taken, as a share of the page's scrollable height.
export const SECTION_AT = [0.38, 0.68];

// The tall capture: the top of the page as one continuous picture, 960 × 1800 WebP
// (two thirds of a 1440 px wide window, 2700 px of page). A shorter page gives the
// whole page, as tall as it is.
export const TALL = { width: 960, height: 1800, quality: 0.7 };
// How much of the page the tall picture holds, in CSS px, for a window `viewW` wide.
export const tallPageHeight = (viewW) => Math.round((viewW * TALL.height) / TALL.width);

// Where to scroll for each frame of a stitched tall capture: one screen at a time from
// the top until `tallPageHeight` (or the end of the page) is covered. The last frame
// stops at the end of the page, so frames can overlap there. Returns { targets, height }
// with `height` the CSS px of page the picture will hold.
export function tallFrames(pageH, viewH, viewW) {
  const height = Math.min(pageH, tallPageHeight(viewW));
  const maxScroll = Math.max(0, pageH - viewH);
  const targets = [];
  for (let y = 0; y < height; y += viewH) targets.push(Math.min(y, maxScroll));
  return { targets: [...new Set(targets)], height };
}

// The scroll position for a section: `at` of the way down, never above the second screen.
export const sectionScroll = (at, pageH, viewH) => Math.max(viewH, Math.round((pageH - viewH) * at));
// Pages shorter than about two screens get no sections (the tile keeps one picture).
export const hasRoomForSections = (pageH, viewH) => pageH >= viewH * 2.1;

export function coverCrop(srcW, srcH, outW = PREVIEW.width, outH = PREVIEW.height) {
  const want = outW / outH;
  if (srcW / srcH > want) {
    const w = Math.round(srcH * want);
    return { sx: Math.round((srcW - w) / 2), sy: 0, sw: w, sh: srcH };
  }
  return { sx: 0, sy: 0, sw: srcW, sh: Math.round(srcW / want) };
}

// Returns { base64, dataUrl, size, flat, sig } (flat: see isFlat below; sig: see nearlySame). A <canvas> and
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
  const flat = isFlat(ctx.getImageData(0, 0, opts.width, opts.height).data);
  const small = document.createElement('canvas');
  small.width = 32;
  small.height = 20;
  const sctx = small.getContext('2d');
  sctx.drawImage(canvas, 0, 0, 32, 20);
  const sig = signature(sctx.getImageData(0, 0, 32, 20).data);
  const dataUrl = canvas.toDataURL('image/webp', opts.quality);
  if (!dataUrl.startsWith('data:image/webp')) throw new Error('This browser could not encode WebP.');
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return { base64, dataUrl, flat, sig, size: Math.floor((base64.length * 3) / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0) };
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
