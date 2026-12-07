// Pure helpers shared by the popup and the tests: no chrome.* and no network here.

// Where the tree lives in the repo, and where previews go.
export const BOOKMARKS_PATH = 'src/data/bookmarks.json';
export const PREVIEW_DIR = 'public/previews';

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

// Every bookmark with the folder names above it.
export function walkBookmarks(tree, visit, trail = []) {
  for (const node of tree || []) {
    if (node.type === 'folder') walkBookmarks(node.children, visit, [...trail, node.name]);
    else if (node.type === 'bookmark') visit(node, trail);
  }
}

// The bookmark with the same normalised URL, or null.
export function findDuplicate(tree, url) {
  const target = normalizeUrl(url);
  let hit = null;
  walkBookmarks(tree, (node, trail) => {
    if (!hit && node.url && normalizeUrl(node.url) === target) hit = { node, trail };
  });
  return hit;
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

// The new bookmark entry, in the key order the existing ones use.
export function makeEntry({ name, url, tags, siblings, added }) {
  const clean = cleanUrl(url);
  const label = String(name).trim() || clean;
  const entry = { type: 'bookmark', id: uniqueId(label, clean, siblings), name: label, url: clean };
  const t = [...new Set((tags || []).map((x) => String(x).trim()).filter(Boolean))];
  if (t.length) entry.tags = t;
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

// Everything one save needs: the new entry, the new file text and the preview path.
export function planSave({ tree, folderPath = [], name, url, tags, added = today() }) {
  if (!isSavableUrl(url)) throw new Error('Only http and https pages can be saved.');
  const dup = findDuplicate(tree, url);
  if (dup) {
    const err = new Error(`Already in Trove: ${[...dup.trail, dup.node.name].join(' / ')}`);
    err.code = 'DUPLICATE';
    err.duplicate = dup;
    throw err;
  }
  const siblings = folderChildren(structuredClone(tree), folderPath);
  if (!siblings) throw new Error('That folder no longer exists. Reopen the popup to reload the folders.');
  const entry = makeEntry({ name, url, tags, siblings, added });
  const next = addBookmark(tree, folderPath, entry);
  return {
    entry,
    json: serializeTree(next),
    previewPath: `${PREVIEW_DIR}/${getSlug(entry.url)}.webp`,
  };
}
