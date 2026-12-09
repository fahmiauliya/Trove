// Random pick (option A): the Random button in the Bookmarks toolbar and "Another one"
// on the bookmark page it opens.
//
// A pick comes from every bookmark under the current folder (at the top, every
// bookmark in Trove, the ones inside folders too) that matches the page types and tags
// that are on. With a filter on that is exactly the grid's list; with none, the grid
// shows the folder tiles plus loose bookmarks, and a pick can land inside a folder
// (the owner's call). A pick is never the same bookmark as the one before it, unless
// it is the only one there is.
//
// The page opened by a pick carries where it came from in its address:
//   /bookmarks/<id>?random=1&folder=a/b&type=landing&tags=grid
// so "Another one" rolls again from the same set, even after a reload.
import { folderBookmarks, folderPath, itemForNode, tagLabel } from './references.js';
import { bookmarksUnder, isFiltering, matches, readFilter, typeLabel } from './bookmarkFilters.js';

// The bookmarks the grid lists for a folder and filter (in folder order; the grid sorts them).
export function shownItems(folder, filter) {
  if (isFiltering(filter)) return bookmarksUnder(folder).filter((it) => matches(it, filter));
  return folderBookmarks(folder).map(itemForNode).filter(Boolean);
}

// What Random picks from: every bookmark under `folder`, at any depth, matching `filter`.
export const pickPool = (folder, filter) => bookmarksUnder(folder).filter((it) => matches(it, filter));

// One item from `pool`, never the one with `lastKey` when there is another to choose.
export function pickRandom(pool, lastKey = null, rand = Math.random) {
  if (!pool.length) return null;
  const from = pool.length > 1 ? pool.filter((it) => it.key !== lastKey) : pool;
  return from[Math.min(from.length - 1, Math.floor(rand() * from.length))];
}

// What a pick is "from": "Landing", "Landing, Blog · grid", "Landing in Website Reference",
// "Website Reference", or "all bookmarks" with no folder and no filter.
export function pickSource(filter, folderName = null) {
  const parts = [filter.types.map(typeLabel).join(', '), filter.tags.map(tagLabel).join(', ')].filter(Boolean);
  const what = parts.join(' · ');
  if (folderName) return what ? `${what} in ${folderName}` : folderName;
  return what || 'all bookmarks';
}

// The address of a picked bookmark's page.
export function pickHref(item, folderIds, filter) {
  const q = new URLSearchParams();
  q.set('random', '1');
  if (folderIds.length) q.set('folder', folderIds.join('/'));
  if (filter.types.length) q.set('type', filter.types.join(','));
  if (filter.tags.length) q.set('tags', filter.tags.join(','));
  return `/bookmarks/${encodeURIComponent(item.id)}?${q.toString().replace(/%2C/g, ',').replace(/%2F/g, '/')}`;
}

// Back from the address: { folderIds, filter } for a random pick, else null.
export function readPick(search) {
  const q = new URLSearchParams(search);
  if (q.get('random') !== '1') return null;
  const folderIds = (q.get('folder') || '').split('/').filter(Boolean);
  const { types, tags } = readFilter(search);
  return { folderIds, filter: { types, tags, sort: 'recent', order: [] } };
}

// Where a pick context points in the Bookmarks tab: the folder node (the deepest one
// that still exists), its name (null at the top) and the items to pick from.
export function pickContext(tab, ctx) {
  const path = folderPath(tab, ctx.folderIds);
  const folder = path.length ? path[path.length - 1] : tab;
  return {
    folder,
    folderIds: path.map((f) => f.id),
    filter: ctx.filter,
    label: pickSource(ctx.filter, path.length ? folder.name : null),
    pool: pickPool(folder, ctx.filter),
  };
}

// The last pick, kept for the session so a new roll from the grid never repeats it.
const LAST_KEY = 'trove:last-pick';
let lastPick = null;
export function lastPicked() {
  try {
    return sessionStorage.getItem(LAST_KEY) || lastPick;
  } catch {
    return lastPick;
  }
}
export function rememberPick(key) {
  lastPick = key;
  try {
    sessionStorage.setItem(LAST_KEY, key);
  } catch {
    /* storage blocked */
  }
}

// The dice tumble lasts this long, then the page opens (about 300ms in all).
export const ROLL_MS = 260;
export const OPEN_MS = 300;
// With reduced motion: no tumble, the button dims this long.
export const DIM_MS = 160;
