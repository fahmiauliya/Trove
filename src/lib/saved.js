// Bookmarks the visitor saved (behind FLAGS.save): a list of item keys kept in
// this browser only. Every tile reads the same set and re-renders when it changes.
import { useSyncExternalStore } from 'react';

const KEY = 'trove:saved';
let saved = new Set();
try {
  saved = new Set(JSON.parse(localStorage.getItem(KEY) || '[]'));
} catch {
  saved = new Set();
}
const subs = new Set();

export function toggleSaved(key) {
  const next = new Set(saved);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  saved = next;
  try {
    localStorage.setItem(KEY, JSON.stringify([...next]));
  } catch {
    /* private mode: kept for this visit only */
  }
  for (const fn of subs) fn();
}

const subscribe = (fn) => {
  subs.add(fn);
  return () => subs.delete(fn);
};
export const useSaved = () => useSyncExternalStore(subscribe, () => saved, () => saved);
