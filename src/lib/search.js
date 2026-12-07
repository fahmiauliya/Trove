// Search index, matching and ranking. Plain functions, no React.
//   - entries: every reference (bookmarks, components, open source, visuals),
//     the bookmark folders, the Visuals sections and the canvas text items
//   - tags: one entry per tag with the items that carry it
//   - recent: the last 8 things opened from search or clicked on cards
import { tabs } from '../data/references.js';
import { allItems, folderStats, getSlug, isFolder, isTree, itemForNode, tagSlug, walkBookmarks } from './references.js';
import { sectionColors } from '../components/canvas/sections.js';
import { displayNotes } from './notes.js';
import { pageTypeOf, typeLabel } from './bookmarkFilters.js';

export const RECENT_KEY = 'trove:recent';
const CANVAS_KEY = 'rooted:visuals-canvas:v5';
export const GROUPS = ['Folders', 'Bookmarks', 'In your notes', 'Components', 'Open Source', 'Visuals', 'Tags'];
// A locked tab (Visuals, for now) gets no scope, no "go to" entry and no results.
const openTabs = tabs.filter((t) => !t.locked);
const visualsOpen = openTabs.some((t) => t.id === 'visuals');
export const SCOPES = [{ id: 'all', label: 'All' }, ...openTabs.map((t) => ({ id: t.id, label: t.label }))];
export const GROUP_SCOPE = { Folders: 'bookmarks', Bookmarks: 'bookmarks', 'In your notes': 'bookmarks', Components: 'components', 'Open Source': 'open-source', Visuals: 'visuals' };

const KIND_OF_TAB = { bookmarks: 'bookmark', components: 'component', 'open-source': 'open-source', visuals: 'visual' };
const GROUP_OF = { folder: 'Folders', bookmark: 'Bookmarks', component: 'Components', 'open-source': 'Open Source', visual: 'Visuals', section: 'Visuals', text: 'Visuals', tag: 'Tags' };
const SCOPE_OF = { folder: 'bookmarks', bookmark: 'bookmarks', component: 'components', 'open-source': 'open-source', visual: 'visuals', section: 'visuals', text: 'visuals' };

// Lowercase, accents stripped, "-", "." and "/" dropped ("Land-book" -> "landbook").
export function normalize(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[-./]/g, '');
}
export const wordsOf = (s) => normalize(s).split(/[^a-z0-9]+/).filter(Boolean);

// Damerau–Levenshtein (optimal string alignment) distance.
export function damerau(a, b) {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const d = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) d[i][0] = i;
  for (let j = 0; j <= n; j += 1) d[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[m][n];
}
const typoBudget = (len) => (len >= 8 ? 2 : len >= 4 ? 1 : 0);

const field = (text, weight) => ({ n: normalize(text), words: wordsOf(text), weight });

// How one query word matches one field: 1 exact, 2 field starts with it,
// 3 a word starts with it, 4 substring, 5 typo (edit distance within budget), 0 none.
export function matchWord(f, w) {
  if (!f.n) return 0;
  if (f.n === w) return 1;
  if (f.n.startsWith(w)) return 2;
  if (f.words.some((x) => x.startsWith(w))) return 3;
  if (f.n.includes(w)) return 4;
  const k = typoBudget(w.length);
  if (k && f.words.some((x) => x.length >= 4 && Math.abs(x.length - w.length) <= k && damerau(x, w) <= k)) return 5;
  return 0;
}

// Every word must match somewhere (AND). Score = Σ weight × (6 − tier) of the
// best field per word; `tier` is the name field's best tier (for sorting).
export function scoreEntry(e, qwords) {
  let score = 0;
  let nameTier = 9;
  for (const w of qwords) {
    let best = 0;
    for (const f of e.fields) {
      const t = matchWord(f, w);
      if (!t) continue;
      best = Math.max(best, f.weight * (6 - t));
      if (f.weight === 5 && t < nameTier) nameTier = t;
    }
    if (!best) return null;
    score += best;
  }
  return { score, tier: nameTier };
}

// Character ranges of `name` to highlight for the query words (prefix,
// substring or the closest typo-tolerant word).
export function highlightRanges(name, qwords) {
  const src = String(name || '');
  const map = [];
  let n = '';
  for (let i = 0; i < src.length; i += 1) {
    const c = normalize(src[i]);
    for (const ch of c) {
      n += ch;
      map.push(i);
    }
  }
  const ranges = [];
  for (const w of qwords) {
    if (!w) continue;
    const idx = n.indexOf(w);
    if (idx >= 0) {
      ranges.push([map[idx], map[idx + w.length - 1] + 1]);
      continue;
    }
    const k = typoBudget(w.length);
    if (!k) continue;
    const re = /[a-z0-9]+/g;
    let m;
    while ((m = re.exec(n))) {
      const x = m[0];
      if (x.length >= 4 && Math.abs(x.length - w.length) <= k && damerau(x, w) <= k) {
        ranges.push([map[m.index], map[m.index + x.length - 1] + 1]);
        break;
      }
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const r of ranges) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([...r]);
  }
  return out;
}

// ---- the index ----
let base = null;
function buildBase() {
  const entries = [];
  const tagMap = new Map();
  for (const item of allItems) {
    const kind = KIND_OF_TAB[item.tabId] || 'bookmark';
    const where = item.folderNames ? item.folderNames.join(' / ') : item.sectionTitle;
    const e = {
      id: `item:${item.key}`,
      kind,
      group: GROUP_OF[kind],
      scope: SCOPE_OF[kind],
      name: item.name,
      path: where,
      tabId: item.tabId,
      folderIds: item.folderIds || [],
      item,
      url: item.url,
      domain: item.domain,
      tags: (item.tags || []).map(tagSlug),
      fields: [field(item.name, 5), ...(item.tags || []).map((t) => field(t, 3)), field(item.folderNames ? item.folderNames.join(' ') : item.sectionTitle, 2), field(item.description || '', 1), field(item.domain, 1)],
    };
    entries.push(e);
    // The bookmark's notes: found by their own text only ("In your notes").
    if (item.tabId === 'bookmarks') {
      for (const n of displayNotes(item.notes)) {
        entries.push({
          id: `note:${item.id}:${n.id}`,
          kind: 'note',
          group: 'In your notes',
          scope: 'bookmarks',
          name: item.name,
          path: n.num == null ? 'Note' : `Note ${n.num}`,
          text: n.text,
          num: n.num,
          spot: n.num == null ? null : { x: n.x, y: n.y },
          typeLabel: typeLabel(pageTypeOf(item)),
          bookmarkId: item.id,
          noteRef: n.num == null ? n.id : String(n.num),
          item,
          domain: item.domain,
          fields: [field(n.text, 3)],
        });
      }
    }
    for (const t of item.tags || []) {
      const slug = tagSlug(t);
      if (!tagMap.has(slug)) tagMap.set(slug, { label: t, items: [] });
      tagMap.get(slug).items.push(e);
    }
  }
  // Bookmark folders, at any depth.
  const bookmarks = tabs.find(isTree);
  const walk = (nodes, path) => {
    for (const n of nodes || []) {
      if (!isFolder(n)) continue;
      const ids = [...path.map((f) => f.id), n.id];
      const kids = [...walkBookmarks(n.children)].map(({ node }) => itemForNode(node)).filter(Boolean);
      entries.push({
        id: `folder:${ids.join('/')}`,
        kind: 'folder',
        group: 'Folders',
        scope: 'bookmarks',
        name: n.name,
        path: path.map((f) => f.name).join(' / ') || 'Bookmarks',
        folder: n,
        folderIds: ids,
        stats: folderStats(n),
        previews: kids.slice(0, 4),
        fields: [field(n.name, 5), field(path.map((f) => f.name).join(' '), 2)],
      });
      walk(n.children, [...path, n]);
    }
  };
  if (bookmarks) walk(bookmarks.children, []);
  const tabEntries = openTabs.map((t) => ({ id: `tab:${t.id}`, kind: 'tab', name: t.label, tabId: t.id, path: 'Tab' }));
  const visuals = visualsOpen ? tabs.find((t) => t.id === 'visuals') : null;
  const sectionEntries = (visuals?.sections || []).map((s) => ({ id: `section:section:${s.id}`, kind: 'section', group: 'Visuals', scope: 'visuals', name: s.title, path: 'Visuals', canvasId: `section:${s.id}`, color: '#ffffff', count: s.items.length, fields: [field(s.title, 5)] }));
  const tagEntries = [...tagMap.entries()].map(([slug, t]) => ({ id: `tag:${slug}`, kind: 'tag', group: 'Tags', scope: 'all', name: t.label, slug, count: t.items.length, path: `${t.items.length} item${t.items.length === 1 ? '' : 's'}`, items: t.items, fields: [field(t.label, 5)] }));
  return { entries, tagMap, tabEntries, sectionEntries, tagEntries };
}
export const getBase = () => base || (base = buildBase());

function readCanvas() {
  try {
    const raw = localStorage.getItem(CANVAS_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return Array.isArray(data?.items) ? data.items : null;
  } catch {
    return null;
  }
}

// The full index: the data file plus, from the saved canvas, the sections as
// they are now (title, color, count), the text items, and each link card's id.
export function buildIndex() {
  const b = getBase();
  const saved = visualsOpen ? readCanvas() : null;
  const sections = [];
  const texts = [];
  const linkIds = new Map();
  for (const it of saved || []) {
    if (it.type === 'section') sections.push({ id: `section:${it.id}`, kind: 'section', group: 'Visuals', scope: 'visuals', name: it.title || 'Untitled section', path: 'Visuals', canvasId: it.id, color: sectionColors(it.color).bg, count: saved.filter((c) => c.parentId === it.id).length, fields: [field(it.title || '', 5)] });
    else if (it.type === 'text' && String(it.text || '').trim()) texts.push({ id: `text:${it.id}`, kind: 'text', group: 'Visuals', scope: 'visuals', name: String(it.text).trim(), path: 'Visuals', canvasId: it.id, text: it, fields: [field(it.text, 5)] });
    else if (it.type === 'link' && it.url) linkIds.set(it.url, it.id);
  }
  const sectionEntries = saved ? sections : b.sectionEntries;
  const entries = [...b.entries.map((e) => (e.kind === 'visual' ? { ...e, canvasId: linkIds.get(e.url) || `link:${getSlug(e.url)}` } : e)), ...sectionEntries, ...texts];
  const byId = new Map([...entries, ...b.tagEntries, ...b.tabEntries].map((e) => [e.id, e]));
  return { entries, tagEntries: b.tagEntries, tabEntries: b.tabEntries, folders: entries.filter((e) => e.kind === 'folder'), sections: sectionEntries, byId };
}

export const tagByLabel = (index, text) => index.tagEntries.find((t) => t.slug === tagSlug(text)) || null;
export const topTags = (index, n = 12) => [...index.tagEntries].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, n);

// Search: `query` text (a trailing "#xyz" is a tag being typed), `chips`
// (tag slugs that every result must carry), `scope` ('all' or a tab id).
// Returns groups in GROUPS order and the match counts per scope.
export function runSearch(index, { query, chips, scope }) {
  const tagMatch = query.match(/(?:^|\s)#(\S*)$/);
  const tagTyped = tagMatch ? normalize(tagMatch[1]) : null;
  const qwords = wordsOf(query.replace(/(?:^|\s)#\S*/g, ' '));
  const hasQuery = qwords.length > 0 || tagTyped !== null || chips.length > 0;

  let pool = index.entries;
  if (chips.length) pool = pool.filter((e) => e.tags && chips.every((c) => e.tags.includes(c)));
  const scored = [];
  for (const e of pool) {
    if (!qwords.length) {
      scored.push({ e, score: 0, tier: 9 });
      continue;
    }
    const r = scoreEntry(e, qwords);
    if (r) scored.push({ e, ...r });
  }
  scored.sort((a, b) => b.score - a.score || a.tier - b.tier || a.e.name.localeCompare(b.e.name));

  const counts = { all: scored.length };
  for (const s of SCOPES) if (s.id !== 'all') counts[s.id] = scored.filter((x) => x.e.scope === s.id).length;

  const inScope = scope === 'all' ? scored : scored.filter((x) => x.e.scope === scope);

  // Tags: while typing "#…" they lead; otherwise they match like anything else (All scope only).
  let tagRows = [];
  if (tagTyped !== null || (scope === 'all' && qwords.length)) {
    tagRows = index.tagEntries
      .filter((t) => !chips.includes(t.slug))
      .map((t) => {
        if (tagTyped !== null) {
          if (!tagTyped) return { e: t, score: t.count, tier: 9 };
          const tier = matchWord(t.fields[0], tagTyped);
          return tier ? { e: t, score: (6 - tier) * 5 + t.count / 100, tier } : null;
        }
        const r = scoreEntry(t, qwords);
        return r ? { e: t, ...r } : null;
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score || a.tier - b.tier || a.e.name.localeCompare(b.e.name));
  }

  const groups = [];
  for (const name of GROUPS) {
    const rows = name === 'Tags' ? tagRows : inScope.filter((x) => x.e.group === name);
    if (rows.length) groups.push({ name, rows, total: rows.length });
  }
  if (tagTyped !== null) groups.sort((a, b) => (a.name === 'Tags' ? -1 : b.name === 'Tags' ? 1 : 0));
  return { groups, counts, qwords, tagTyped, hasQuery };
}

// The closest name when nothing matched ("Did you mean Awwwards?").
export function suggest(index, query) {
  const q = normalize(query.replace(/#\S*/g, ''));
  if (q.length < 3) return null;
  let best = null;
  for (const e of index.entries) {
    const d = damerau(normalize(e.name), q);
    if (d <= Math.max(2, Math.floor(q.length / 3)) && (!best || d < best.d)) best = { e, d };
  }
  return best ? best.e : null;
}

// ---- recent ----
export function getRecent() {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
export function addRecent(id) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...getRecent().filter((x) => x !== id)].slice(0, 8)));
  } catch {
    /* storage blocked */
  }
}
export function clearRecent() {
  try {
    localStorage.removeItem(RECENT_KEY);
  } catch {
    /* ignore */
  }
}
