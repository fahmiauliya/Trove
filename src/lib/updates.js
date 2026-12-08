// What's new: the update log (src/data/updates.json), its addresses and the "seen" memory.
//
// Entries are listed newest first (by `date`; entries on the same date keep their
// order in the file). The page lives at /whats-new (?kind=bookmarks filters it) and one
// entry at /whats-new/<id>; vercel.json sends both to index.html.
//
// The blue dot on the "What's new" links: localStorage keeps the newest entry date the
// visitor has seen (trove:whats-new-seen, "YYYY-MM-DD"), written when the page opens. The
// dot shows while the newest entry is newer than that, so it comes back when an entry is
// added. Without storage the dot always shows (until the page is opened in this visit).
import data from '../data/updates.json' with { type: 'json' };
import { allItems } from './references.js';
import { pictureLayouts } from './bookmarkPicture.js';

export const SEEN_KEY = 'trove:whats-new-seen';
export const SEEN_EVENT = 'trove:whats-new-seen';
export const BASE = '/whats-new';

export const KINDS = [
  ['bookmarks', 'Bookmarks'],
  ['components', 'Components'],
  ['open-source', 'Open Source'],
  ['site', 'Site'],
];
export const kindLabel = (id) => (KINDS.find(([k]) => k === id) || [id, 'Site'])[1];

// Tests can swap the data before the app loads: window.__TROVE_UPDATES__ = [...].
const source = () => (typeof window !== 'undefined' && Array.isArray(window.__TROVE_UPDATES__) ? window.__TROVE_UPDATES__ : data);

export function sortEntries(list) {
  return list
    .map((e, i) => ({ e, i }))
    .sort((a, b) => (a.e.date === b.e.date ? a.i - b.i : a.e.date < b.e.date ? 1 : -1))
    .map(({ e }) => e);
}

let cached = null;
export const entries = () => (cached ||= sortEntries(source()));
export const newestDate = () => entries()[0]?.date || null;
export const findEntry = (id) => entries().find((e) => e.id === id) || null;

// "2026-12-08" → "Dec 8, 2026" (read as a calendar date, never shifted by time zone).
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${MONTHS[+m[2] - 1]} ${+m[3]}, ${m[1]}` : iso || '';
}

// ---- addresses ----
export function parseUpdatesPath(pathname) {
  const m = /^\/whats-new(?:\/([^/]+))?\/?$/.exec(pathname || '');
  if (!m) return null;
  let id = null;
  try {
    id = m[1] ? decodeURIComponent(m[1]) : null;
  } catch {
    id = null;
  }
  return { id };
}
export const entryPath = (id) => `${BASE}/${encodeURIComponent(id)}`;
export const listPath = (kind) => (kind ? `${BASE}?kind=${encodeURIComponent(kind)}` : BASE);
export const readKind = (search) => {
  const k = new URLSearchParams(search || '').get('kind');
  return KINDS.some(([id]) => id === k) ? k : null;
};

// ---- seen memory ----
let seenThisVisit = null; // the newest date opened during this visit (works without storage)
export function readSeen() {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}
// What the visitor had seen when this visit started: entries newer than it are "New".
const seenAtStart = typeof window !== 'undefined' ? readSeen() : null;
export function markSeen() {
  const newest = newestDate();
  if (!newest) return;
  seenThisVisit = newest;
  try {
    const prev = localStorage.getItem(SEEN_KEY);
    if (!prev || prev < newest) localStorage.setItem(SEEN_KEY, newest);
  } catch {
    /* storage blocked: the dot comes back on the next visit */
  }
  window.dispatchEvent(new Event(SEEN_EVENT));
}
export function hasUnseen() {
  const newest = newestDate();
  if (!newest) return false;
  const seen = [readSeen(), seenThisVisit].filter(Boolean).sort().pop();
  return !seen || seen < newest;
}
// An entry is "New" when it is newer than what the visitor had seen before this visit;
// on a first visit, when it is from the last 14 days.
const DAY = 24 * 60 * 60 * 1000;
export function isNewEntry(entry, now = Date.now()) {
  if (seenAtStart) return entry.date > seenAtStart;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(entry.date || '');
  if (!m) return false;
  const age = now - new Date(+m[1], +m[2] - 1, +m[3]).getTime();
  return age >= 0 && age <= 14 * DAY;
}

// ---- pictures ----
// An entry's pictures: its own screenshots, or the bookmarks and components it names
// (their names, pictures and links come from the data, so they always match the site).
export function entryBookmarks(entry) {
  return (entry.bookmarks || [])
    .map((id) => allItems.find((it) => it.tabId === 'bookmarks' && it.id === id))
    .filter(Boolean)
    .map((item) => ({ item, src: pictureLayouts(item)[0]?.srcs[0] || null }));
}
export function entryComponents(entry) {
  return (entry.components || [])
    .map((name) => allItems.find((it) => it.tabId === 'components' && it.name === name))
    .filter(Boolean)
    .map((item) => ({ item, src: item.media?.poster || item.media?.image || null }));
}
