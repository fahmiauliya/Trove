// Each bookmark has its own page at /bookmarks/<id> (vercel.json sends those paths to
// index.html). Moving between the grid and a page uses history.pushState, so the
// browser's back button returns to the grid; the grid's address (folder, filters)
// and scroll spot are kept in sessionStorage to come back to the same place.
import { allItems } from './references.js';

export const NAV_EVENT = 'trove:navigate';
const RETURN_KEY = 'trove:grid-return';

export function bookmarkPath(id, note) {
  const q = note != null && note !== '' ? `?note=${encodeURIComponent(note)}` : '';
  return `/bookmarks/${encodeURIComponent(id)}${q}`;
}

// "/bookmarks/linear" → "linear"; null for any other path.
export function parseBookmarkPath(pathname) {
  const m = /^\/bookmarks\/([^/]+)\/?$/.exec(pathname || '');
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
}

export const findBookmark = (id) => allItems.find((it) => it.tabId === 'bookmarks' && it.id === id) || null;

export function navigate(url, { replace = false, state = null } = {}) {
  if (replace) window.history.replaceState(state, '', url);
  else window.history.pushState(state, '', url);
  window.dispatchEvent(new Event(NAV_EVENT));
}

// From a card: remember where the grid was, then open the page.
export function openBookmark(item, note) {
  openBookmarkAt(item, bookmarkPath(item.id, note));
}

// The same, to any address of the page (a random pick carries its set in it).
export function openBookmarkAt(item, href) {
  try {
    sessionStorage.setItem(RETURN_KEY, JSON.stringify({ href: window.location.pathname + window.location.search + window.location.hash, y: window.scrollY, key: item.key }));
  } catch {
    /* storage blocked */
  }
  navigate(href, { state: { fromGrid: true } });
  window.scrollTo({ top: 0 });
}

// The grid spot saved when the page was opened from it (and still matching the address).
export function takeGridReturn() {
  try {
    const raw = sessionStorage.getItem(RETURN_KEY);
    if (!raw) return null;
    const r = JSON.parse(raw);
    sessionStorage.removeItem(RETURN_KEY);
    return r && r.href === window.location.pathname + window.location.search + window.location.hash ? r : null;
  } catch {
    return null;
  }
}

// Back to Bookmarks: the browser's back when the page was opened from the grid
// (same scroll spot and filters), else the Bookmarks tab.
export function backToGrid(item) {
  if (window.history.state?.fromGrid) {
    window.history.back();
    return;
  }
  const folder = item?.folderIds?.length ? `/${item.folderIds.join('/')}` : '';
  navigate(`/#bookmarks${folder}`);
  window.scrollTo({ top: 0 });
}
