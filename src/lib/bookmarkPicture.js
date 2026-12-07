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
//   3. single: the older single preview (item.image, or /previews/<slug>.webp),
//      zoomed to fill the card from the top (the design's rule for short pages).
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

// The best single picture of the page, for Download and the phone sheet.
export const bestImageSrc = (item) => pictureLayouts(item)[0]?.srcs[0] || null;
