// Pure helpers shared by the popup and the tests: no chrome.* and no network here.

// Where the tree lives in the repo, and where previews go.
export const BOOKMARKS_PATH = 'src/data/bookmarks.json';
export const PREVIEW_DIR = 'public/previews';
// Bookmarks v2: one tall picture of the top of the page (960 × 1440 WebP, see TALL in
// image.js), next to the preview: public/previews/<slug>-tall.webp.
export const tallPath = (url) => `${PREVIEW_DIR}/${getSlug(url)}-tall.webp`;
export const tallSrc = (url) => `/previews/${getSlug(url)}-tall.webp`;

// Page types, as on the site (src/lib/bookmarkFilters.js). The popup shows three as
// chips and the rest behind "10 more".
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
export const QUICK_TYPES = ['landing', 'portfolio', 'blog-post'];
export const isPageType = (id) => PAGE_TYPES.some(([t]) => t === id);
export const pageTypeLabel = (id) => (PAGE_TYPES.find(([t]) => t === id) || [, 'Other'])[1];

// A first guess from the address: the home page is Landing, /pricing is Pricing,
// /blog/… is Blog Post, and so on; Other when nothing fits.
export function guessPageType(url) {
  let path = '';
  try {
    path = new URL(url).pathname.toLowerCase().replace(/\/+$/, '');
  } catch {
    return 'other';
  }
  const parts = path.split('/').filter(Boolean);
  // A leading language code (/en, /fr-fr) says nothing about the page.
  if (parts.length && /^[a-z]{2}(-[a-z]{2})?$/.test(parts[0])) parts.shift();
  if (!parts.length) return 'landing';
  const [first] = parts;
  const deep = parts.length > 1;
  if (/^(pricing|plans|price|prices)$/.test(first)) return 'pricing';
  if (/^(blog|journal|news|articles|posts|insights|stories)$/.test(first)) return deep ? 'blog-post' : 'blog';
  if (/^(about|about-us|company|team|studio|info)$/.test(first)) return 'about';
  if (/^(careers?|jobs|join|join-us|hiring)$/.test(first)) return 'career';
  if (/^(sign-?up|register|join-now|get-started|signin|sign-in|login)$/.test(first)) return 'sign-up';
  if (/^(case-stud(y|ies)|work|projects?|cases)$/.test(first)) return deep ? 'case-study' : 'portfolio';
  if (/^(products?|item|p)$/.test(first) && deep) return 'product-page';
  if (/^(shop|store)$/.test(first)) return 'ecommerce';
  if (/^(collections?|catalog|products)$/.test(first)) return 'product-listing';
  if (/^(portfolio|showcase)$/.test(first)) return 'portfolio';
  return 'other';
}

// The README's slug rule, the same as getSlug in src/lib/references.js:
// the URL without https:// and www., everything that isn't a letter or digit turned into "-".
export function getSlug(url) {
  return String(url)
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Query parameters that only say where a click came from.
const TRACKING = /^(utm_[a-z_]+|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid|yclid|_ga|_gl|ref_src|ref_url)$/i;

// The URL as it is stored: tracking parameters and the #hash dropped, and the
// lone "/" of a bare domain removed (https://saaspo.com, like the existing items).
export function cleanUrl(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return String(raw).trim();
  }
  for (const key of [...u.searchParams.keys()]) if (TRACKING.test(key)) u.searchParams.delete(key);
  u.hash = '';
  let s = u.toString();
  if (u.pathname === '/' && !u.search) s = s.replace(/\/$/, '');
  return s;
}

// The form two URLs are compared in: no scheme, no www., lowercase host, no
// trailing slash, no hash, no tracking parameters, the other parameters sorted.
export function normalizeUrl(raw) {
  let u;
  try {
    u = new URL(String(raw).trim());
  } catch {
    return String(raw).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const port = u.port && u.port !== '80' && u.port !== '443' ? `:${u.port}` : '';
  const path = u.pathname.replace(/\/+$/, '');
  const params = [...u.searchParams.entries()]
    .filter(([k]) => !TRACKING.test(k))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const query = params.length ? `?${new URLSearchParams(params).toString()}` : '';
  return `${host}${port}${path}${query}`;
}

// Only ordinary web pages can be saved.
export function isSavableUrl(raw) {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

// Every bookmark with the folder names (trail) and ids (path) above it.
export function walkBookmarks(tree, visit, trail = [], path = []) {
  for (const node of tree || []) {
    if (node.type === 'folder') walkBookmarks(node.children, visit, [...trail, node.name], [...path, node.id]);
    else if (node.type === 'bookmark') visit(node, trail, path);
  }
}

// The bookmark with the same normalised URL as { node, trail, path }, or null.
export function findDuplicate(tree, url) {
  const target = normalizeUrl(url);
  let hit = null;
  walkBookmarks(tree, (node, trail, path) => {
    if (!hit && node.url && normalizeUrl(node.url) === target) hit = { node, trail, path };
  });
  return hit;
}

// Folder names for a path of ids (["website-reference"] → ["Website Reference"]).
export function folderNames(tree, path) {
  const names = [];
  let nodes = tree;
  for (const id of path || []) {
    const f = (nodes || []).find((n) => n.type === 'folder' && n.id === id);
    if (!f) break;
    names.push(f.name);
    nodes = f.children;
  }
  return names;
}

// The folders directly inside a path, as { id, name, hasFolders }.
export function subfolders(tree, path) {
  const nodes = folderChildren(structuredClone(tree), path) || [];
  return nodes
    .filter((n) => n.type === 'folder')
    .map((n) => ({ id: n.id, name: n.name, hasFolders: (n.children || []).some((c) => c.type === 'folder') }));
}

const SEPARATORS = /\s+[|\u2013\u2014\u00b7:\-\u2022]\s+/;

// The page title without the site's tagline: "Linear – The system for …" → "Linear",
// "Pricing | Stripe" → "Pricing". The part that names the site wins when it is short.
export function trimTitle(title, url) {
  const t = String(title || '').replace(/\s+/g, ' ').trim();
  const parts = t.split(SEPARATORS).map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) return t;
  let brand = '';
  try {
    brand = new URL(url).hostname.replace(/^www\./, '').split('.')[0].toLowerCase();
  } catch {}
  const squash = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
  const named = brand && parts.find((x) => squash(x) === brand.replace(/[^a-z0-9]/g, ''));
  if (named && t.toLowerCase().startsWith(named.toLowerCase())) return named;
  return parts[0];
}

// Up to `limit` existing tags that fit the page (a tag word appears in the title or
// URL), most used first; the most used tags fill the rest.
export function suggestForPage(known, { title = '', url = '' } = {}, picked = [], limit = 4) {
  const hay = `${title} ${url}`.toLowerCase();
  const taken = new Set(picked.map((t) => t.toLowerCase()));
  const free = known.filter((k) => !taken.has(k.tag.toLowerCase()));
  const fits = free.filter((k) => k.tag.toLowerCase().split(/\s+/).some((w) => w.length > 2 && hay.includes(w)));
  const rest = free.filter((k) => !fits.includes(k));
  return [...fits, ...rest].slice(0, limit).map((k) => k.tag);
}

// All folders as { path: ['website-reference', …], label: 'Website Reference / …', depth }.
// The top level comes first with an empty path.
export function listFolders(tree) {
  const out = [{ path: [], label: 'Bookmarks (top level)', depth: 0 }];
  const walk = (nodes, path, names) => {
    for (const node of nodes || []) {
      if (node.type !== 'folder') continue;
      const p = [...path, node.id];
      const n = [...names, node.name];
      out.push({ path: p, label: n.join(' / '), name: node.name, depth: p.length });
      walk(node.children, p, n);
    }
  };
  walk(tree, [], []);
  return out;
}

// Tags in use, most used first (ties alphabetical), with their counts.
export function listTags(tree) {
  const counts = new Map();
  walkBookmarks(tree, (node) => {
    for (const tag of node.tags || []) {
      const key = tag.toLowerCase();
      const cur = counts.get(key);
      if (cur) cur.count += 1;
      else counts.set(key, { tag, count: 1 });
    }
  });
  return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

// A typed tag takes the spelling already in use ("scroll trigger" → "Scroll trigger").
export function canonicalTag(typed, known) {
  const t = String(typed).trim().replace(/\s+/g, ' ');
  if (!t) return '';
  const hit = known.find((k) => k.tag.toLowerCase() === t.toLowerCase());
  return hit ? hit.tag : t;
}

// Tag suggestions for what is typed, leaving out the ones already picked.
export function suggestTags(query, known, picked = [], limit = 8) {
  const q = String(query).trim().toLowerCase();
  const taken = new Set(picked.map((t) => t.toLowerCase()));
  const free = known.filter((k) => !taken.has(k.tag.toLowerCase()));
  if (!q) return free.slice(0, limit).map((k) => k.tag);
  const starts = free.filter((k) => k.tag.toLowerCase().startsWith(q));
  const inside = free.filter((k) => !k.tag.toLowerCase().startsWith(q) && k.tag.toLowerCase().includes(q));
  return [...starts, ...inside].slice(0, limit).map((k) => k.tag);
}

// Today as YYYY-MM-DD in local time (isNew on the site reads it as a local date).
export function today(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

// The folder's children array for a path of ids, or null when the path is gone.
export function folderChildren(tree, path) {
  let nodes = tree;
  for (const id of path) {
    const folder = (nodes || []).find((n) => n.type === 'folder' && n.id === id);
    if (!folder) return null;
    folder.children = folder.children || [];
    nodes = folder.children;
  }
  return nodes;
}

// An id from the name, unique inside its folder (gsap, gsap-2, …).
export function uniqueId(name, url, siblings) {
  const base = getSlug(name) || getSlug(url) || 'bookmark';
  const taken = new Set((siblings || []).map((n) => n.id));
  if (!taken.has(base)) return base;
  let i = 2;
  while (taken.has(`${base}-${i}`)) i += 1;
  return `${base}-${i}`;
}

// The key order of an entry.
const ENTRY_KEYS = ['type', 'id', 'name', 'url', 'tags', 'thumbnail', 'image', 'tall', 'trimmed', 'edge', 'pageType', 'typeGuessed', 'sections', 'added'];

// The colour along the bottom of the saved picture (#rrggbb, see edgeColour in
// image.js): a card taller than its picture fills the rest with it.
const isEdge = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/.test(c);

// The new bookmark entry, in the key order the existing ones use. `pageType` and
// `tall` (Bookmarks v2; true when a tall picture is saved with it), `trimmed` (empty
// bands were cut out of it) and `edge` are only written when given, so an entry saved
// without them looks exactly like the older ones.
export function makeEntry({ name, url, tags, siblings, added, pageType, tall, trimmed, edge }) {
  const clean = cleanUrl(url);
  const label = String(name).trim() || clean;
  const entry = { type: 'bookmark', id: uniqueId(label, clean, siblings), name: label, url: clean };
  const t = [...new Set((tags || []).map((x) => String(x).trim()).filter(Boolean))];
  if (t.length) entry.tags = t;
  if (tall) entry.tall = tallSrc(clean);
  if (tall && trimmed) entry.trimmed = true;
  if (isEdge(edge)) entry.edge = edge;
  if (pageType && isPageType(pageType)) entry.pageType = pageType;
  entry.added = added;
  return entry;
}

// A copy of the tree with the entry appended to the folder (the newest item goes last,
// as in the data file). Throws when the folder no longer exists.
export function addBookmark(tree, folderPath, entry) {
  const copy = structuredClone(tree);
  const children = folderChildren(copy, folderPath);
  if (!children) throw new Error('That folder no longer exists. Reopen the popup to reload the folders.');
  children.push(entry);
  return copy;
}

// The file text exactly as it is kept in the repo: 2-space JSON and a final newline.
export function serializeTree(tree) {
  return `${JSON.stringify(tree, null, 2)}\n`;
}

// The folder the entry goes into, creating `newFolder` (a name) under folderPath first.
// Returns the children array and the final path of ids.
function targetFolder(tree, folderPath, newFolder) {
  const children = folderChildren(tree, folderPath);
  if (!children) throw new Error('That folder no longer exists. Reopen the popup to reload the folders.');
  const name = String(newFolder || '').trim();
  if (!name) return { children, path: [...folderPath] };
  const existing = children.find((n) => n.type === 'folder' && n.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    existing.children = existing.children || [];
    return { children: existing.children, path: [...folderPath, existing.id] };
  }
  const folder = { type: 'folder', id: uniqueId(name, '', children), name, children: [] };
  // Folders go after the other folders, before the loose bookmarks.
  const at = children.findIndex((n) => n.type !== 'folder');
  children.splice(at === -1 ? children.length : at, 0, folder);
  return { children: folder.children, path: [...folderPath, folder.id] };
}

// Everything one save needs: the new entry, the new file text and the preview path.
export function planSave({ tree, folderPath = [], newFolder = '', name, url, tags, added = today(), pageType, tall, trimmed, edge }) {
  if (!isSavableUrl(url)) throw new Error('Only http and https pages can be saved.');
  const dup = findDuplicate(tree, url);
  if (dup) {
    const err = new Error(`Already in Trove: ${[...dup.trail, dup.node.name].join(' / ')}`);
    err.code = 'DUPLICATE';
    err.duplicate = dup;
    throw err;
  }
  const next = structuredClone(tree);
  const target = targetFolder(next, folderPath, newFolder);
  const entry = makeEntry({ name, url, tags, siblings: target.children, added, pageType, tall, trimmed, edge });
  target.children.push(entry);
  return {
    entry,
    folderPath: target.path,
    json: serializeTree(next),
    previewPath: `${PREVIEW_DIR}/${getSlug(entry.url)}.webp`,
    tallPath: entry.tall ? tallPath(entry.url) : null,
  };
}

// Changes to a bookmark already in Trove (found again by its URL): name, tags and
// folder. It keeps its URL, id and date; in the same folder it keeps its place,
// moved it goes last in the new folder.
// `pageType`, `tall` and `edge` change only when given (tall: a new tall picture comes
// with it, and `trimmed` says whether bands were cut from that one).
// A type given here is the owner's pick, so a `typeGuessed` mark from the backfill goes.
export function planUpdate({ tree, url, folderPath = [], newFolder = '', name, tags, pageType, tall, trimmed, edge }) {
  const next = structuredClone(tree);
  const dup = findDuplicate(next, url);
  if (!dup) throw new Error('This bookmark is no longer in Trove. Reopen the popup to save it again.');
  const from = folderChildren(next, dup.path);
  const index = from.indexOf(dup.node);
  const label = String(name).trim() || dup.node.name;
  const t = [...new Set((tags || []).map((x) => String(x).trim()).filter(Boolean))];
  const updated = { ...dup.node, name: label };
  if (t.length) updated.tags = t;
  else delete updated.tags;
  if (pageType && isPageType(pageType)) {
    updated.pageType = pageType;
    delete updated.typeGuessed;
  }
  if (tall) {
    updated.tall = tallSrc(updated.url);
    if (trimmed) updated.trimmed = true;
    else delete updated.trimmed;
  }
  if (isEdge(edge)) updated.edge = edge;
  // Keep the key order of the other entries.
  const ordered = {};
  for (const k of ENTRY_KEYS) if (k in updated) ordered[k] = updated[k];
  for (const k of Object.keys(updated)) if (!(k in ordered)) ordered[k] = updated[k];

  const same = !String(newFolder || '').trim() && folderPath.join('/') === dup.path.join('/');
  let finalPath = dup.path;
  if (same) from[index] = ordered;
  else {
    from.splice(index, 1);
    const target = targetFolder(next, folderPath, newFolder);
    ordered.id = uniqueId(ordered.name === dup.node.name ? dup.node.id : ordered.name, ordered.url, target.children);
    if (!target.children.some((n) => n.id === dup.node.id)) ordered.id = dup.node.id;
    target.children.push(ordered);
    finalPath = target.path;
  }
  return {
    entry: ordered,
    folderPath: finalPath,
    json: serializeTree(next),
    previewPath: `${PREVIEW_DIR}/${getSlug(ordered.url)}.webp`,
    tallPath: tall ? tallPath(ordered.url) : null,
  };
}
