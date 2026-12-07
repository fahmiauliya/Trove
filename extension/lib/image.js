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

// Where each frame goes in the tall picture. `frames` are [{ y }]: how far the page
// (or its container) was scrolled for that frame, in CSS px; the frames' pixels are
// `dpr` times the window's `viewW` × `viewH`. The first frame is drawn whole, fixed
// headers and all. With a `box` (the scrolling container's place in the window, see
// scrollerBox in page.js) the later frames give only that box, since what is around it
// doesn't move; without one they are drawn whole, one under the other. A later frame
// drawn over an earlier one (the last screen stops at the end of the page) has the
// same page under it. Returns { width, height, ops: [{ k, sx, sy, sw, sh, dx, dy, dw, dh }] }
// for drawImage(frame k, …).
export function tallLayout({ frames, viewW, viewH, dpr = 1, box = null, height }) {
  const s = TALL.width / viewW;
  const y0 = frames[0]?.y || 0;
  const ops = frames.map((f, k) => {
    const r = k === 0 || !box ? { x: 0, y: 0, w: viewW, h: viewH } : box;
    const shift = k === 0 ? 0 : f.y - y0;
    return {
      k,
      sx: Math.round(r.x * dpr),
      sy: Math.round(r.y * dpr),
      sw: Math.round(r.w * dpr),
      sh: Math.round(r.h * dpr),
      dx: Math.round(r.x * s),
      dy: Math.round((r.y + shift) * s),
      dw: Math.round(r.w * s),
      dh: Math.round(r.h * s),
    };
  });
  return { width: TALL.width, height: Math.round(height * s), ops };
}

// The frames (PNG data URLs from captureVisibleTab) stitched into the tall picture on an
// OffscreenCanvas: { base64, dataUrl, size, flat, w, h }. Around a container, the
// rows under the first screen take the colour of the first frame's bottom-left corner.
export async function stitchTall(frames, { viewW, viewH, box = null, height }) {
  const bitmaps = await Promise.all(frames.map(async (f) => createImageBitmap(await (await fetch(f.png)).blob())));
  const dpr = bitmaps[0].width / viewW;
  const plan = tallLayout({ frames, viewW, viewH, dpr, box, height });
  const canvas = new OffscreenCanvas(plan.width, plan.height);
  const ctx = canvas.getContext('2d');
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
  const pixels = ctx.getImageData(0, 0, plan.width, plan.height).data;
  const flat = isFlat(pixels);
  const band = emptyBand(pixels, plan.width, plan.height);
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: TALL.quality });
  if (blob.type !== 'image/webp') throw new Error('This browser could not encode WebP.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { base64: btoa(bin), dataUrl: URL.createObjectURL(blob), size: blob.size, flat, band, w: plan.width, h: plan.height };
}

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
