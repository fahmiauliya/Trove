// The check on the Trove toolbar icon (Extension v3): a page that is in Trove shows the
// icon with a small dark check in its corner and the tooltip "Saved to Trove".
//
// The list of saved pages is kept in chrome.storage.local (normalised URLs, see
// core.js normalizeUrl): the popup writes it whenever it has read the Trove tree, and
// background.js adds a page as soon as its save lands. background.js sets the icon of
// each tab from that list when the tab loads or changes address.

import { isSavableUrl, normalizeUrl, walkBookmarks } from './core.js';

export const SAVED_KEY = 'troveSavedUrls';
export const SAVED_TITLE = 'Saved to Trove';
export const PLAIN_ICON = Object.freeze({ 16: 'icons/icon-16.png', 32: 'icons/icon-32.png' });
export const SAVED_ICON = Object.freeze({ 16: 'icons/saved-16.png', 32: 'icons/saved-32.png' });

// Every bookmark's normalised URL in the tree, sorted, no repeats.
export function savedUrls(tree) {
  const set = new Set();
  walkBookmarks(tree, (node) => {
    if (node.url) set.add(normalizeUrl(node.url));
  });
  return [...set].sort();
}

// The list with one more page (kept sorted, no repeats).
export function withSavedUrl(list, url) {
  const key = normalizeUrl(url);
  const set = new Set(Array.isArray(list) ? list : []);
  set.add(key);
  return [...set].sort();
}

// Is this page in Trove? Only web pages can be.
export function isSavedUrl(list, url) {
  if (!url || !isSavableUrl(url) || !Array.isArray(list)) return false;
  return list.includes(normalizeUrl(url));
}

// What the toolbar shows for a tab: the icon paths and, when saved, the tooltip.
export function iconState(saved) {
  return saved ? { path: SAVED_ICON, title: SAVED_TITLE, saved: true } : { path: PLAIN_ICON, title: null, saved: false };
}

// Sets one tab's icon (and tooltip when saved) through chrome.action (or a stand-in).
// A tab that is not saved goes back to the plain icon and the extension's own title.
export async function applyIcon(action, tabId, saved) {
  const st = iconState(saved);
  await action.setIcon({ tabId, path: { ...st.path } });
  const title = st.title || (await action.getTitle({}).catch(() => 'Save to Trove'));
  await action.setTitle({ tabId, title });
  return st;
}

// Storage helpers (store is chrome.storage.local or a stand-in with get/set).
export async function readSaved(store) {
  const got = await store.get({ [SAVED_KEY]: [] });
  return Array.isArray(got[SAVED_KEY]) ? got[SAVED_KEY] : [];
}
export const writeSaved = (store, list) => store.set({ [SAVED_KEY]: list });
export async function addSaved(store, url) {
  const list = withSavedUrl(await readSaved(store), url);
  await writeSaved(store, list);
  return list;
}
