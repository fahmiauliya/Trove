// Bookmarks v2: page types, filters and sort, and their place in the URL.
//
// A filter is { types: ['landing'], tags: ['grid'], sort: 'recent' | 'oldest', saved: false }.
// In the URL: ?type=landing,pricing&tags=grid,3d&sort=oldest&saved=1, anything at its
// default left out. The older ?tag=slug (one tag) is still read.
//
// Bookmarks without a page type count as "Other": they show under All and Other only
// (the owner's call until older bookmarks get their types).
import { isFolder, itemForNode, tagSlug } from './references.js';

export const PAGE_TYPES = [
  ['landing', 'Landing'],
  ['portfolio', 'Portfolio'],
  ['blog', 'Blog'],
  ['ecommerce', 'Ecommerce'],
  ['about', 'About Us'],
  ['career', 'Career'],
  ['sign-up', 'Sign Up'],
  ['pricing', 'Pricing'],
  ['case-study', 'Case Study'],
  ['blog-post', 'Blog Post'],
  ['product-listing', 'Product listing'],
  ['product-page', 'Product page'],
  ['other', 'Other'],
];
const TYPE_IDS = new Set(PAGE_TYPES.map(([id]) => id));
export const typeLabel = (id) => (PAGE_TYPES.find(([t]) => t === id) || PAGE_TYPES[PAGE_TYPES.length - 1])[1];
export const pageTypeOf = (item) => (TYPE_IDS.has(item?.pageType) ? item.pageType : 'other');

// `order` remembers in which order filters were turned on, so Esc can clear the
// last one; it is not part of the URL.
export const EMPTY_FILTER = Object.freeze({ types: [], tags: [], sort: 'recent', saved: false, order: [] });
const FILTER_PARAMS = ['type', 'tags', 'tag', 'sort', 'saved'];

const list = (v) => (v || '').split(',').map((s) => s.trim()).filter(Boolean);

export function readFilter(search) {
  const q = new URLSearchParams(search);
  const types = [...new Set(list(q.get('type')).filter((t) => TYPE_IDS.has(t)))];
  const tags = [...new Set([...list(q.get('tags')), ...list(q.get('tag'))].map(tagSlug).filter(Boolean))];
  const saved = q.get('saved') === '1';
  const order = [...types.map((t) => `type:${t}`), ...tags.map((t) => `tag:${t}`), ...(saved ? ['saved'] : [])];
  return { types, tags, sort: q.get('sort') === 'oldest' ? 'oldest' : 'recent', saved, order };
}

// Turn one page type or tag on or off.
export function toggle(f, kind, id) {
  const key = kind === 'type' ? 'types' : 'tags';
  const on = f[key].includes(id);
  const token = `${kind}:${id}`;
  return {
    ...f,
    [key]: on ? f[key].filter((x) => x !== id) : [...f[key], id],
    order: on ? f.order.filter((x) => x !== token) : [...f.order, token],
  };
}
export const setSaved = (f, saved) => ({ ...f, saved, order: saved ? [...f.order.filter((x) => x !== 'saved'), 'saved'] : f.order.filter((x) => x !== 'saved') });
export const clearTypes = (f) => ({ ...f, types: [], order: f.order.filter((x) => !x.startsWith('type:')) });
export const clearAll = (f) => ({ ...EMPTY_FILTER, sort: f.sort });

// Esc: the filter turned on last goes off.
export function popLast(f) {
  const last = f.order[f.order.length - 1];
  if (!last) return f;
  if (last === 'saved') return setSaved(f, false);
  const [kind, ...rest] = last.split(':');
  return toggle(f, kind, rest.join(':'));
}

// The URL with the filter written in (and the legacy ?tag= removed).
export function writeFilter(href, f) {
  const url = new URL(href);
  for (const k of FILTER_PARAMS) url.searchParams.delete(k);
  if (f.types.length) url.searchParams.set('type', f.types.join(','));
  if (f.tags.length) url.searchParams.set('tags', f.tags.join(','));
  if (f.sort !== 'recent') url.searchParams.set('sort', f.sort);
  if (f.saved) url.searchParams.set('saved', '1');
  // Keep the commas readable.
  return url.toString().replace(/%2C/g, ',');
}

export const clearFilterParams = (href) => {
  const url = new URL(href);
  for (const k of FILTER_PARAMS) url.searchParams.delete(k);
  return url.toString();
};

export const activeCount = (f) => f.types.length + f.tags.length + (f.saved ? 1 : 0);
export const isFiltering = (f) => activeCount(f) > 0;

// Every bookmark item under a folder at any depth, in folder order (a folder's own
// bookmarks, then its subfolders), each with its position for sorting.
export function bookmarksUnder(folder) {
  const out = [];
  const visit = (f) => {
    for (const n of f.children || []) if (!isFolder(n)) out.push(itemForNode(n));
    for (const n of f.children || []) if (isFolder(n)) visit(n);
  };
  visit(folder);
  return out.filter(Boolean);
}

// Position in the data file: the extension appends new bookmarks, so a later
// position means newer when there is no `added` date.
const order = new WeakMap();
export function indexOrder(roots) {
  let i = 0;
  const visit = (nodes) => {
    for (const n of nodes || []) {
      if (isFolder(n)) visit(n.children);
      else {
        const it = itemForNode(n);
        if (it) order.set(it, i);
        i += 1;
      }
    }
  };
  visit(roots);
}

export function sortItems(items, sort) {
  const key = (it) => [it.added || '', order.get(it) ?? 0];
  const out = [...items].sort((a, b) => {
    const [da, ia] = key(a);
    const [db, ib] = key(b);
    return da === db ? ia - ib : da < db ? -1 : 1;
  });
  return sort === 'oldest' ? out : out.reverse();
}

export function matches(item, f, savedSet) {
  if (f.types.length && !f.types.includes(pageTypeOf(item))) return false;
  if (f.tags.length) {
    const own = new Set((item.tags || []).map(tagSlug));
    if (!f.tags.every((t) => own.has(t))) return false;
  }
  if (f.saved && !(savedSet && savedSet.has(item.key))) return false;
  return true;
}

// Tags in a set of items as [{ slug, label, count }], most used first.
export function tagCounts(items) {
  const m = new Map();
  for (const it of items)
    for (const t of it.tags || []) {
      const slug = tagSlug(t);
      const cur = m.get(slug);
      if (cur) cur.count += 1;
      else m.set(slug, { slug, label: t, count: 1 });
    }
  return [...m.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

// Counts for each page type, with the other active filters (not the types) applied.
export function typeCounts(items, f, savedSet) {
  const without = { ...f, types: [] };
  const counts = Object.fromEntries(PAGE_TYPES.map(([id]) => [id, 0]));
  for (const it of items) if (matches(it, without, savedSet)) counts[pageTypeOf(it)] += 1;
  return counts;
}
