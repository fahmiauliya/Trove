// Notes on a bookmark's tall picture (the bookmark page, /bookmarks/<id>).
//
// Data: each bookmark in src/data/bookmarks.json may carry
//   notes: [{ id: 'n4k2', text: '…', date: '2026-12-07', x: 55, y: 18 }, …]
// x and y are the spot on the tall picture in % of its width and height (one
// decimal). A note saved from the extension popup has no spot (no x/y): it is
// listed first with a pen icon and has no pin. Pins are numbered 1, 2, 3… in the
// order the placed notes are stored.
//
// Writing: only the owner, from a browser with the Save to Trove extension. The
// extension's content script (extension/trove-page.js) answers this page's "hello"
// with whether a token is set, and commits note changes to the repo with that token;
// the token never reaches the page. Until Vercel has rebuilt (about a minute), the
// owner's last notes for a bookmark are kept in this browser (see pending below).

export const NOTE_MAX = 280;
const PAGE = 'trove-site';
const EXT = 'trove-extension';

export const isPlaced = (n) => Number.isFinite(n?.x) && Number.isFinite(n?.y);

// The notes as shown: pen notes first, then the placed ones, each with its pin number.
export function displayNotes(notes) {
  const list = Array.isArray(notes) ? notes.filter((n) => n && typeof n.text === 'string' && n.text.trim()) : [];
  const pens = list.filter((n) => !isPlaced(n)).map((n) => ({ ...n, num: null }));
  let k = 0;
  const placed = list.filter(isPlaced).map((n) => ({ ...n, num: (k += 1) }));
  return [...pens, ...placed];
}

export const newNoteId = () => `n${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 5)}`;

export function todayIso(now = new Date()) {
  const p = (v) => String(v).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parseIso = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
};
// "Dec 5" (a note's date) and "Dec 5, 2026" (the saved date).
export const shortDate = (iso) => {
  const p = parseIso(iso);
  return p ? `${MONTHS[p.m - 1]} ${p.d}` : '';
};
export const longDate = (iso) => {
  const p = parseIso(iso);
  return p ? `${MONTHS[p.m - 1]} ${p.d}, ${p.y}` : '';
};

export const roundPct = (v) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;

// ---- the owner's notes not yet on the live site ----------------------------------
const PENDING_KEY = 'trove:notes-pending';
const PENDING_MS = 30 * 60 * 1000;
const sameNotes = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);
function readPending() {
  try {
    const v = JSON.parse(localStorage.getItem(PENDING_KEY) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}
function writePending(all) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(all));
  } catch {
    /* storage blocked */
  }
}
// The notes to show: the owner's newer copy while the site catches up, else the data's.
export function notesWithPending(id, built) {
  const all = readPending();
  const p = all[id];
  if (!p) return built || [];
  if (Date.now() - p.at > PENDING_MS || sameNotes(p.notes, built)) {
    delete all[id];
    writePending(all);
    return built || [];
  }
  return p.notes;
}
export function rememberPending(id, notes) {
  const all = readPending();
  all[id] = { notes, at: Date.now() };
  writePending(all);
}

// ---- the bridge to the extension -------------------------------------------------
let owner = null; // null: not known yet
const ownerListeners = new Set();
const waiting = new Map(); // request id → { resolve, timer }
let started = false;
// Dev only: ?owner=1 shows the owner's view without the extension (writes stay in this
// browser), for screenshots and the site checks.
const devOwner = () => Boolean(import.meta.env?.DEV) && new URLSearchParams(window.location.search).get('owner') === '1';

function setOwner(v) {
  if (owner === v) return;
  owner = v;
  ownerListeners.forEach((fn) => fn(v));
}

function start() {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== window.location.origin) return;
    const d = e.data;
    if (!d || d.source !== EXT) return;
    if (d.type === 'owner' || d.type === 'ready') {
      if (d.type === 'ready') window.postMessage({ source: PAGE, type: 'hello' }, window.location.origin);
      else setOwner(Boolean(d.owner));
    } else if (d.type === 'notes-result' && waiting.has(d.id)) {
      const w = waiting.get(d.id);
      waiting.delete(d.id);
      clearTimeout(w.timer);
      w.resolve(d);
    }
  });
  window.postMessage({ source: PAGE, type: 'hello' }, window.location.origin);
}

// Calls fn(isOwner) now (when known) and whenever it changes. Returns the unsubscribe.
export function watchOwner(fn) {
  if (devOwner()) {
    fn(true);
    return () => {};
  }
  start();
  ownerListeners.add(fn);
  if (owner !== null) fn(owner);
  return () => ownerListeners.delete(fn);
}

// Sends one change to the extension to commit: { action: 'add'|'edit'|'delete', bookmarkId, note?, noteId?, text?, x?, y? }.
// Resolves to { ok, message? }.
export function sendNoteChange(op) {
  if (devOwner()) return Promise.resolve({ ok: true, dev: true });
  start();
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      resolve({ ok: false, message: 'The extension did not answer.' });
    }, 45000);
    waiting.set(id, { resolve, timer });
    window.postMessage({ source: PAGE, type: 'notes-write', id, op }, window.location.origin);
  });
}

// Where each pin goes, in px inside the picture (w × h): { left, top } per note id, where
// left is the pin's left edge and top its point (the bottom). Pins stay inside the
// picture, and a pin that would cover an earlier one moves to the nearest free place
// beside it (searched outwards on a half-step grid), so close pins sit side by side.
// The gap (6 px) leaves room for the selected pin, which grows 15% (about 4 px).
export function layoutPins(placed, w, h, size = 28, gap = 6) {
  const out = new Map();
  if (!w || !h) return out;
  const clampL = (v) => Math.min(Math.max(v, 0), Math.max(0, w - size));
  const clampT = (v) => Math.min(Math.max(v, size), h);
  const d = size + gap;
  const done = [];
  const free = (l, t) => !done.some((o) => Math.abs(o.l - l) < d && Math.abs(o.t - t) < d);
  const steps = [];
  for (let i = -12; i <= 12; i += 1) for (let j = -12; j <= 12; j += 1) steps.push([i * (d / 2), j * (d / 2)]);
  // Nearest first; on a tie, sideways before up or down, right before left.
  steps.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]) || Math.abs(a[1]) - Math.abs(b[1]) || b[0] - a[0]);
  for (const n of placed) {
    const l0 = clampL((n.x / 100) * w);
    const t0 = clampT((n.y / 100) * h);
    let at = { l: l0, t: t0 };
    for (const [dx, dy] of steps) {
      const l = l0 + dx;
      const t = t0 + dy;
      if (l < 0 || l > w - size || t < size || t > h) continue;
      if (free(l, t)) {
        at = { l, t };
        break;
      }
    }
    done.push(at);
    out.set(n.id, { left: Math.round(at.l * 10) / 10, top: Math.round(at.t * 10) / 10 });
  }
  return out;
}
