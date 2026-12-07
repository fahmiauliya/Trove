// Which picture a bookmark card shows (Bookmarks v3, the tall card).
//
// The card is 2:3 and always shows the page from its top. In order:
//   1. tall: one 960 × 1440 capture of the top of the page
//      (public/previews/<slug>-tall.webp). The field is read loosely, so the data
//      can be written in any of these shapes:
//        tall: '/previews/x-tall.webp' | 'previews/x-tall.webp' | 'x-tall.webp'
//        tall: { src: '…' }  (or { file: '…' }, extra keys such as w and h ignored)
//        tall: true          (the file is at the usual path for the slug)
//   2. stack: an older v2 bookmark's top capture and its sections, one under the
//      other at full width (three 16:10 captures fill a 2:3 card).
//   3. single: the older single preview (item.image, or /previews/<slug>.webp).
// A picture that covers 2/3 of the card's height or more sits at the top at full
// width, never zoomed. A card is never left with a grey gap: below a picture
// shorter than the card, the rest is filled with the page's own bottom-edge colour
// (item.edge, "#rrggbb", or else sampled from the picture's last rows in the
// browser: edgeColour below). A single picture that would cover less than 2/3
// (a one-screen capture, 16:10 or so) is zoomed gently instead, so the card is not
// mostly a band of edge colour: by at most 1.5x, centred horizontally, the page's
// top still at the card's top, the edge colour below what is left. The zoom also
// stops before the logo and nav in the picture's top band reach the card's sides,
// so they stay readable (zoomFor and sideRoom below). This only applies to the
// grid's cards: the phone sheet and Download keep the full picture.
// A layout whose first picture fails to load gives way to the next one, so a
// `tall` entry that arrives before its file does no harm. When all fail, the card
// shows "Preview not available".
import { getSlug } from './references.js';

const asPath = (s) => {
  if (typeof s !== 'string' || !s.trim()) return null;
  const v = s.trim();
  if (/^(https?:)?\/\//.test(v) || v.startsWith('/') || v.startsWith('data:')) return v;
  return `/${v.replace(/^public\//, '').replace(/^(?!previews\/)/, 'previews/')}`;
};

export function tallSrc(item) {
  const t = item?.tall;
  if (t === true) return item.url ? `/previews/${getSlug(item.url)}-tall.webp` : null;
  if (t && typeof t === 'object') return asPath(t.src || t.file || t.path);
  return asPath(t);
}

export function pictureLayouts(item) {
  const out = [];
  const tall = tallSrc(item);
  if (tall) out.push({ kind: 'tall', srcs: [tall] });
  const secs = (Array.isArray(item?.sections) ? item.sections : []).map((s) => asPath(s?.src)).filter(Boolean);
  if (secs.length > 1) out.push({ kind: 'stack', srcs: secs });
  else if (secs.length === 1) out.push({ kind: 'single', srcs: secs });
  const legacy = asPath(item?.image) || (item?.url ? `/previews/${getSlug(item.url)}.webp` : null);
  if (legacy && !out.some((o) => o.srcs[0] === legacy)) out.push({ kind: 'single', srcs: [legacy] });
  return out;
}

// The card's height over its width (2:3).
export const CARD_RATIO = 3 / 2;
// Below this share of the card's height a single picture is zoomed.
export const ZOOM_BELOW = 2 / 3;
// The most a short picture is zoomed.
export const MAX_ZOOM = 1.5;

// Would a picture of this natural size, shown at the card's full width, cover less
// than ZOOM_BELOW of the card's height? (Less tall than wide, for a 2:3 card.)
export const coversLittle = (w, h) => w > 0 && h > 0 && h / w / CARD_RATIO < ZOOM_BELOW;

// How much to zoom a lone picture of natural size w × h: 1 unless it covers little;
// else enough to fill the card's height, but at most MAX_ZOOM, and no more than keeps
// the content of its top band in view: `room` is the share of the width left empty
// on the nearer side of that band (sideRoom), and a centred zoom z hides (z − 1) / 2z
// of the width on each side, keeping SIDE_GAP of the card clear beside that content.
// With room unknown (null) the picture is not zoomed.
export const SIDE_GAP = 0.01;
export function zoomFor(w, h, room) {
  if (!coversLittle(w, h) || room == null) return 1;
  const fill = (CARD_RATIO * w) / h;
  const free = Math.max(0, room - SIDE_GAP);
  const keep = free >= 0.5 ? MAX_ZOOM : 1 / (1 - 2 * free);
  return Math.max(1, Math.min(MAX_ZOOM, fill, keep));
}

// The share of a loaded picture's width that is empty at the sides of its top band
// (the top 10% of the width in rows: where a page's logo and nav sit), on the side
// with less: a column counts as content where any row differs clearly from that
// row's own colour at the picture's edge. null if the picture can't be read.
export function sideRoom(img) {
  if (!img?.naturalWidth) return null;
  try {
    const W = 240;
    const rows = Math.max(1, Math.min(img.naturalHeight, Math.round(img.naturalWidth * 0.1)));
    const H = Math.max(1, Math.round((rows * W) / img.naturalWidth));
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, img.naturalWidth, rows, 0, 0, W, H);
    const { data } = g.getImageData(0, 0, W, H);
    const px = (x, y) => (y * W + x) * 4;
    const differs = (i, j) => Math.abs(data[i] - data[j]) + Math.abs(data[i + 1] - data[j + 1]) + Math.abs(data[i + 2] - data[j + 2]) > 36;
    let left = W;
    let right = W;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < left; x += 1) if (differs(px(x, y), px(0, y))) { left = x; break; }
      for (let x = 0; x < right; x += 1) if (differs(px(W - 1 - x, y), px(W - 1, y))) { right = x; break; }
    }
    return Math.min(left, right) / W;
  } catch {
    return null;
  }
}

// The best single picture of the page, for Download and the phone sheet.
export const bestImageSrc = (item) => pictureLayouts(item)[0]?.srcs[0] || null;

// The page's bottom-edge colour from the data, if it is a valid hex colour.
export const dataEdge = (item) => (typeof item?.edge === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(item.edge.trim()) ? item.edge.trim() : null);

// The average colour of a loaded picture's last rows, as "#rrggbb" (null if the
// picture can't be read). Remembered per picture.
const edges = new Map();
export function edgeColour(img) {
  const src = img?.currentSrc || img?.src;
  if (!src || !img.naturalWidth) return null;
  if (edges.has(src)) return edges.get(src);
  let out = null;
  try {
    // The picture's last 8 rows, squeezed into 24 × 2 pixels.
    const rows = Math.min(8, img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 2;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, img.naturalHeight - rows, img.naturalWidth, rows, 0, 0, 24, 2);
    const { data } = g.getImageData(0, 0, 24, 2);
    const sum = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k += 1) sum[k] += data[i + k];
    const n = data.length / 4;
    out = `#${sum.map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('')}`;
  } catch {
    out = null;
  }
  edges.set(src, out);
  return out;
}
