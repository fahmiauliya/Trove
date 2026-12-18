// Visuals pictures saved from the hover button on any page (Figma "5 · Visuals · add an image
// from anywhere"). Pure helpers shared by the worker, the page script's tests and Node: no
// chrome.* and no network here.
//
// The data is src/data/visuals.json: the board's sections, each with `images`
// ({ id, src, w, h, alt, url?, tags?, added? }). New pictures go to the Inbox section first.

export const VISUALS_PATH = 'src/data/visuals.json';
export const VISUALS_DIR = 'public/visuals';
export const INBOX_ID = 'inbox';
// The saved picture: 480 px on its longest side, WebP at quality 0.7, no metadata.
export const MAX_SIDE = 480;
export const QUALITY = 0.7;
// Images smaller than this (icons, avatars) get no button.
export const MIN_LONG = 200;
export const MIN_SHORT = 100;
export const MAX_TAGS = 12;
export const MAX_TAG_LENGTH = 24;

export const isBigEnough = (w, h) => Math.max(w, h) >= MIN_LONG && Math.min(w, h) >= MIN_SHORT;

// The saved size: never larger than the source.
export function fitSize(w, h, max = MAX_SIDE) {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

// The best address for an <img>: the largest srcset candidate, else currentSrc, else src.
// Pinterest's pictures come in size folders (236x, 474x, 736x, originals): 736x is plenty
// for 480 px and much lighter than the original.
export function bestSrc({ currentSrc = '', src = '', srcset = '' } = {}) {
  let best = '';
  let bestScore = 0;
  for (const part of String(srcset).split(/,\s+(?=\S)/)) {
    const [url, desc = '1x'] = part.trim().split(/\s+/);
    if (!url) continue;
    const m = /^(\d+(?:\.\d+)?)([wx])$/.exec(desc);
    const score = m ? (m[2] === 'w' ? Number(m[1]) : Number(m[1]) * 1000) : 1000;
    if (score > bestScore) {
      best = url;
      bestScore = score;
    }
  }
  const pick = best || currentSrc || src;
  return pinterestSize(pick);
}

function pinterestSize(url) {
  try {
    const u = new URL(url);
    if (u.hostname === 'i.pinimg.com') u.pathname = u.pathname.replace(/^\/(\d+x(\d+)?|originals)\//, '/736x/');
    return u.href;
  } catch {
    return url;
  }
}

// One key per picture, whatever size of it the page shows: no query or hash, and no
// Pinterest size folder. Used to tell an image is already in Trove.
export function imageKey(url) {
  try {
    const u = new URL(url);
    let path = u.pathname;
    if (u.hostname === 'i.pinimg.com') path = path.replace(/^\/(\d+x(\d+)?|originals)\//, '/');
    return `${u.hostname}${path}`.toLowerCase();
  } catch {
    return String(url || '').toLowerCase();
  }
}

export function slugify(text, words = 5) {
  return String(text || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, words)
    .join('-');
}

// A short, stable hash of a string (FNV-1a), as 6 base-36 characters.
export function shortHash(text) {
  let h = 0x811c9dc5;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(6, '0').slice(-6);
}

// The pin's number when the page (or the link around the image) is a Pinterest pin.
export function pinId(url) {
  const m = /^https?:\/\/([a-z]+\.)?pinterest\.[a-z.]+\/pin\/(\d+)/i.exec(String(url || ''));
  return m ? m[2] : '';
}

const allImages = (data) => (Array.isArray(data) ? data : []).flatMap((s) => s.images || []);

// The picture's id (and file name): pin-<number> for a Pinterest pin, as the site's earlier
// pictures; otherwise a few words of its description and a hash of its address. Unique in
// the file.
export function pictureIdFor({ url = '', alt = '', src = '', host = '' }, data) {
  const taken = new Set(allImages(data).map((img) => img.id));
  const pin = pinId(url);
  let base = pin ? `pin-${pin}` : `${slugify(alt, 4) || slugify(host.replace(/^www\./, ''), 3) || 'image'}-${shortHash(src || url)}`;
  base = base.slice(0, 60).replace(/-+$/, '');
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  return id;
}

// Tags as typed, cleaned: trimmed, single spaces, first letter capital, no duplicates
// (any case), at most MAX_TAGS of MAX_TAG_LENGTH characters. None is fine.
export function cleanTags(list) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    let t = String(raw || '').replace(/\s+/g, ' ').trim().replace(/^#/, '').slice(0, MAX_TAG_LENGTH).trim();
    if (!t) continue;
    t = t[0].toUpperCase() + t.slice(1);
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

// The sections for the chip menu: Inbox first (even when the file has none yet).
export function sectionsOf(data) {
  const list = (Array.isArray(data) ? data : []).map((s) => ({ id: s.id, title: s.title, count: (s.images || []).length }));
  if (!list.some((s) => s.id === INBOX_ID)) list.unshift({ id: INBOX_ID, title: 'Inbox', count: 0 });
  else list.sort((a, b) => (a.id === INBOX_ID ? -1 : b.id === INBOX_ID ? 1 : 0));
  return list;
}

export const sectionTitle = (data, id) => (Array.isArray(data) ? data : []).find((s) => s.id === id)?.title || (id === INBOX_ID ? 'Inbox' : '');

const clone = (data) => JSON.parse(JSON.stringify(Array.isArray(data) ? data : []));

// Finds the section to save into: by id, else by title (a "New…" section typed in the menu,
// made when it isn't there yet). Inbox is made when missing.
function sectionFor(list, { sectionId, newTitle }) {
  const title = String(newTitle || '').replace(/\s+/g, ' ').trim();
  if (title) {
    const same = list.find((s) => String(s.title).trim().toLowerCase() === title.toLowerCase());
    if (same) return same;
    const taken = new Set(list.map((s) => s.id));
    const base = slugify(title, 6) || 'section';
    let id = base;
    for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
    const made = { id, title, description: '', items: [], images: [] };
    list.push(made);
    return made;
  }
  let sec = list.find((s) => s.id === (sectionId || INBOX_ID));
  if (!sec && (sectionId || INBOX_ID) === INBOX_ID) {
    sec = { id: INBOX_ID, title: 'Inbox', description: 'New pictures saved from the browser or the Trove app, waiting to be sorted into a section.', items: [], images: [] };
    list.unshift(sec);
  }
  if (!sec) throw Object.assign(new Error('That section is no longer in Trove. Pick another one.'), { code: 'NO_SECTION' });
  return sec;
}

// Adds a picture. `picture` is { url, alt, src (the image address), host, w, h, tags };
// returns the new data, the entry and where its file goes.
export function planAdd(data, { sectionId = INBOX_ID, newTitle = '', picture, today = new Date().toISOString().slice(0, 10) }) {
  const list = clone(data);
  const id = pictureIdFor(picture, list);
  const sec = sectionFor(list, { sectionId, newTitle });
  if (!Array.isArray(sec.images)) sec.images = [];
  if (!Array.isArray(sec.items)) sec.items = [];
  const tags = cleanTags(picture.tags);
  const alt = String(picture.alt || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const entry = {
    id,
    src: `/visuals/${id}.webp`,
    w: picture.w,
    h: picture.h,
    alt: alt || `Picture from ${String(picture.host || 'the web').replace(/^www\./, '')}`,
    ...(picture.url ? { url: picture.url } : {}),
    ...(tags.length ? { tags } : {}),
    added: today,
  };
  sec.images.push(entry);
  return { data: list, entry, sectionId: sec.id, sectionTitle: sec.title, path: `${VISUALS_DIR}/${id}.webp` };
}

const findPicture = (list, id) => {
  for (const sec of list) {
    const i = (sec.images || []).findIndex((img) => img.id === id);
    if (i >= 0) return { sec, i };
  }
  return null;
};

// Takes a picture off the board (Undo or Remove). Null when it is already gone.
export function planRemove(data, id) {
  const list = clone(data);
  const at = findPicture(list, id);
  if (!at) return null;
  const [entry] = at.sec.images.splice(at.i, 1);
  const path = String(entry.src || '').startsWith('/visuals/') ? `public${entry.src}` : '';
  return { data: list, entry, path };
}

// Sets a picture's tags (none takes the field away).
export function planTags(data, id, tags) {
  const list = clone(data);
  const at = findPicture(list, id);
  if (!at) throw Object.assign(new Error('That picture is no longer in Trove.'), { code: 'GONE' });
  const clean = cleanTags(tags);
  const entry = at.sec.images[at.i];
  if (clean.length) entry.tags = clean;
  else delete entry.tags;
  return { data: list, entry, sectionId: at.sec.id };
}

export const toJson = (data) => `${JSON.stringify(data, null, 2)}\n`;

export function parseVisuals(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw Object.assign(new Error(`${VISUALS_PATH} is not valid JSON.`), { code: 'BAD_DATA' });
  }
  if (!Array.isArray(data)) throw Object.assign(new Error(`${VISUALS_PATH} is not a list of sections.`), { code: 'BAD_DATA' });
  return data;
}

// Chrome's WebP encoder adds an sRGB colour profile (ICCP). Trove's pictures carry no metadata:
// the ICCP, EXIF and XMP chunks are dropped and the VP8X flags say so. Anything that isn't a
// WebP comes back as it was.
export function stripWebp(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const tag = (o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  if (b.length < 20 || tag(0) !== 'RIFF' || tag(8) !== 'WEBP') return b;
  const size = (o) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24);
  const keep = [];
  for (let o = 12; o + 8 <= b.length; ) {
    const len = size(o + 4) >>> 0;
    const end = Math.min(b.length, o + 8 + len + (len & 1));
    const id = tag(o);
    if (!['ICCP', 'EXIF', 'XMP '].includes(id)) {
      const chunk = b.slice(o, end);
      if (id === 'VP8X') chunk[8] &= ~(0x20 | 0x08 | 0x04);
      keep.push(chunk);
    }
    o = end;
  }
  const total = keep.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(12 + total);
  out.set(b.subarray(0, 12));
  const riff = 4 + total;
  out[4] = riff & 255;
  out[5] = (riff >> 8) & 255;
  out[6] = (riff >> 16) & 255;
  out[7] = (riff >>> 24) & 255;
  let at = 12;
  for (const c of keep) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

// "412 KB", "16 KB", "1.2 MB"
export function sizeLabel(bytes) {
  if (!(bytes > 0)) return '';
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1e6) return `${Math.round(bytes / 1000)} KB`;
  return `${(bytes / 1e6).toFixed(1)} MB`;
}
