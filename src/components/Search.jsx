import { Fragment, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { addRecent, buildIndex, getRecent, highlightRanges, runSearch, tagByLabel, topTags } from '../lib/search.js';
import { tabs } from '../data/references.js';
import { countItems } from '../lib/references.js';
import { isMac } from '../lib/platform.js';
import PreviewImage from './PreviewImage.jsx';
import SheetMenu from './canvas/SheetMenu.jsx';
import { CloseIcon, SearchIcon } from './Icons.jsx';
import { FolderArt } from './FolderCard.jsx';

// ------------------------------------------------------------
// Search: a quiet list (Designer's option A). A white window over the dimmed
// page holds one input and the results, grouped Bookmarks / Components /
// Open Source, three per group plus "Show all N". On phones it is a
// full-screen sheet with Cancel. State lives in SearchProvider so the header
// button, the tabs and the window share it.
//   ↑↓ move · ↵ open · ⌘/Ctrl ↵ show in Trove · Tab next group · Esc close
// ------------------------------------------------------------
const SearchCtx = createContext(null);
export const useSearch = () => useContext(SearchCtx);
const phoneQuery = () => window.matchMedia('(max-width: 640px)');
const touchQuery = () => window.matchMedia('(hover: none)');
const PER_GROUP = 3;
const RECENT_ROWS = 3;
const TOP_TAGS = 6;
const NONE_TAGS = 5;

// The groups the window shows, in order, and what feeds each one. Folders sit
// with Bookmarks; a bookmark's notes keep their own group. Visuals is locked,
// so it has no group here (and its items are never in the index).
const SHOWN = [
  { name: 'Bookmarks', from: ['Folders', 'Bookmarks'], noun: 'bookmarks' },
  { name: 'In your notes', from: ['In your notes'], noun: 'notes' },
  { name: 'Components', from: ['Components'], noun: 'components' },
  { name: 'Open Source', from: ['Open Source'], noun: 'projects' },
  { name: 'Tags', from: ['Tags'], noun: 'tags', typedOnly: true },
];

// "Go to" cards: every open tab with its count.
const GO_NOUN = { bookmarks: ['website', 'websites'], components: ['piece', 'pieces'], 'open-source': ['project', 'projects'] };
const goTo = tabs
  .filter((t) => !t.locked && GO_NOUN[t.id])
  .map((t) => {
    const n = countItems(t);
    return { id: `tab:${t.id}`, kind: 'tab', tabId: t.id, name: t.label, detail: `${n} ${GO_NOUN[t.id][n === 1 ? 0 : 1]}` };
  });

function openSite(url) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function SearchProvider({ actions, children }) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState('closed'); // closed | open | closing (fade-out)
  const [query, setQueryState] = useState('');
  const [debounced, setDebounced] = useState('');
  const [chips, setChips] = useState([]);
  const [expanded, setExpanded] = useState([]); // groups opened with "Show all"
  const [active, setActive] = useState(0);
  const [index, setIndex] = useState(null);
  const [recentIds, setRecentIds] = useState([]);
  const [phone, setPhone] = useState(() => phoneQuery().matches);
  const [touch, setTouch] = useState(() => touchQuery().matches);
  const returnFocus = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const pq = phoneQuery();
    const tq = touchQuery();
    const onP = () => setPhone(pq.matches);
    const onT = () => setTouch(tq.matches);
    pq.addEventListener('change', onP);
    tq.addEventListener('change', onT);
    return () => {
      pq.removeEventListener('change', onP);
      tq.removeEventListener('change', onT);
    };
  }, []);

  const openSearch = useCallback(() => {
    returnFocus.current = document.activeElement;
    setIndex(buildIndex());
    setRecentIds(getRecent());
    setQueryState('');
    setDebounced('');
    setChips([]);
    setExpanded([]);
    setActive(0);
    setOpen(true);
    setPhase('open');
  }, []);
  const closeSearch = useCallback(() => {
    setOpen(false);
    setPhase('closing');
    const el = returnFocus.current;
    requestAnimationFrame(() => {
      const target = el && typeof el.focus === 'function' && document.contains(el) ? el : document.querySelector('.bbar__search');
      target?.focus({ preventScroll: true });
    });
  }, []);
  const toggleSearch = useCallback(() => (open ? closeSearch() : openSearch()), [open, openSearch, closeSearch]);
  useEffect(() => {
    if (phase !== 'closing') return undefined;
    const t = setTimeout(() => setPhase('closed'), 140);
    return () => clearTimeout(t);
  }, [phase]);

  // Input: 60ms debounce; "#tag " turns into a chip when the tag exists.
  const setQuery = useCallback(
    (value) => {
      const m = value.match(/(?:^|\s)#([^\s#]+)\s$/);
      if (m && index) {
        const tag = tagByLabel(index, m[1]);
        if (tag) {
          setChips((c) => (c.includes(tag.slug) ? c : [...c, tag.slug]));
          setQueryState(value.slice(0, value.length - m[0].length).trimEnd());
          return;
        }
      }
      setQueryState(value);
    },
    [index]
  );
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 60);
    return () => clearTimeout(t);
  }, [query]);
  useEffect(() => {
    setActive(0);
    setExpanded([]);
  }, [debounced, chips]);

  const addChip = useCallback((slug) => {
    setChips((c) => (c.includes(slug) ? c : [...c, slug]));
    setQueryState('');
    setDebounced('');
    inputRef.current?.focus();
  }, []);
  const removeChip = useCallback((slug) => setChips((c) => c.filter((x) => x !== slug)), []);

  // Global keys: ⌘/Ctrl+K toggles, "/" opens (not while typing), Esc closes.
  useEffect(() => {
    const onKey = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        toggleSearch();
      } else if (e.key === '/' && !mod && !e.altKey && !typing && !open) {
        e.preventDefault();
        openSearch();
      } else if (e.key === 'Escape' && open && e.target !== inputRef.current) {
        e.stopPropagation();
        closeSearch();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, openSearch, closeSearch, toggleSearch]);

  // While open: a body class (shortcuts pause), page scroll locked, the field focused.
  useEffect(() => {
    document.body.classList.toggle('is-search', open);
    if (!open) return undefined;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = 'hidden';
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    return () => {
      clearTimeout(t);
      html.style.overflow = prev;
      document.body.classList.remove('is-search');
    };
  }, [open]);

  const results = useMemo(() => (index ? runSearch(index, { query: debounced, chips, scope: 'all' }) : null), [index, debounced, chips]);
  const emptyState = Boolean(results) && !results.hasQuery;
  const recent = useMemo(() => (index ? recentIds.map((id) => index.byId.get(id)).filter((e) => e && e.kind !== 'tab').slice(0, RECENT_ROWS) : []), [index, recentIds]);
  const tags = useMemo(() => (index ? topTags(index, TOP_TAGS) : []), [index]);

  // One flat list of rows for the keyboard, plus the groups that render them.
  const { rows, groups } = useMemo(() => {
    const rows = [];
    const groups = [];
    const push = (name, list, extra) => {
      const g = { name, rows: [], ...extra };
      for (const r of list) {
        const row = { ...r, i: rows.length, group: groups.length };
        g.rows.push(row);
        rows.push(row);
      }
      groups.push(g);
    };
    if (!results) return { rows, groups };
    if (emptyState) {
      push('Go to', goTo.map((e) => ({ kind: 'entry', e })), { cards: true });
      if (recent.length) push('Recently opened', recent.map((e) => ({ kind: 'entry', e })));
      return { rows, groups };
    }
    for (const def of SHOWN) {
      if (def.typedOnly && results.tagTyped === null) continue;
      const found = results.groups.filter((g) => def.from.includes(g.name)).flatMap((g) => g.rows);
      if (!found.length) continue;
      const cap = !expanded.includes(def.name) && found.length > PER_GROUP;
      const list = (cap ? found.slice(0, PER_GROUP) : found).map((r) => ({ kind: 'entry', e: r.e }));
      if (cap) list.push({ kind: 'showAll', e: null, name: def.name, noun: def.noun, total: found.length });
      push(def.name, list, { total: found.length });
    }
    return { rows, groups };
  }, [results, emptyState, recent, expanded]);
  const activeRow = rows[active] || null;
  const noMatches = Boolean(results) && !emptyState && rows.length === 0;

  // Tab: the first row of the next group (Shift+Tab: the previous one).
  const nextGroup = useCallback(
    (dir) => {
      if (!groups.length) return;
      const cur = rows[active]?.group ?? 0;
      const g = groups[(cur + dir + groups.length) % groups.length];
      if (g.rows.length) setActive(g.rows[0].i);
    },
    [groups, rows, active]
  );

  const activate = useCallback(
    (row, { show = false } = {}) => {
      if (!row) return;
      if (row.kind === 'showAll') {
        setExpanded((x) => [...x, row.name]);
        setActive(row.i); // the first newly shown row takes the "Show all" row's place
        return;
      }
      const e = row.e;
      switch (e.kind) {
        case 'bookmark':
        case 'component':
        case 'open-source':
        case 'visual':
          addRecent(e.id);
          if (show) actions.showItem(e);
          else openSite(e.url);
          closeSearch();
          break;
        case 'folder':
          addRecent(e.id);
          actions.goToFolder(e.folderIds);
          closeSearch();
          break;
        case 'tab':
          actions.selectTab(e.tabId);
          closeSearch();
          break;
        case 'section':
        case 'text':
          actions.focusCanvas(e.canvasId);
          closeSearch();
          break;
        case 'tag':
          addChip(e.slug);
          break;
        case 'note':
          actions.openNote?.(e);
          closeSearch();
          break;
        default:
          break;
      }
    },
    [actions, addChip, closeSearch]
  );

  const value = useMemo(
    () => ({ open, phase, openSearch, closeSearch, query, setQuery, chips, addChip, removeChip, active, setActive, rows, groups, results, index, emptyState, noMatches, tags, activeRow, activate, nextGroup, inputRef, actions, phone, touch }),
    [open, phase, openSearch, closeSearch, query, setQuery, chips, addChip, removeChip, active, rows, groups, results, index, emptyState, noMatches, tags, activeRow, activate, nextGroup, actions, phone, touch]
  );
  return <SearchCtx.Provider value={value}>{children}</SearchCtx.Provider>;
}

// ---- the input row ----
function SearchInput({ s }) {
  const labelOf = (slug) => s.index?.tagEntries.find((t) => t.slug === slug)?.name || slug;

  function onKeyDown(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!s.rows.length) return;
      const d = e.key === 'ArrowDown' ? 1 : -1;
      s.setActive((i) => (i + d + s.rows.length) % s.rows.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      s.activate(s.activeRow, { show: e.metaKey || e.ctrlKey });
    } else if (e.key === 'Tab') {
      e.preventDefault();
      s.nextGroup(e.shiftKey ? -1 : 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      s.closeSearch();
    } else if (e.key === 'Backspace' && !s.query && s.chips.length) {
      e.preventDefault();
      s.removeChip(s.chips[s.chips.length - 1]);
    }
  }

  return (
    <div className="sq">
      <label className="sq__field">
        <SearchIcon className="sq__icon" width={18} height={18} aria-hidden="true" />
        {s.chips.map((slug) => (
          <button key={slug} type="button" className="sq__chip" onClick={() => s.removeChip(slug)} aria-label={`Remove tag ${labelOf(slug)}`}>
            {labelOf(slug)}
            <CloseIcon width={12} height={12} />
          </button>
        ))}
        <input
          ref={s.inputRef}
          className="sq__input"
          type="search"
          role="combobox"
          aria-expanded="true"
          aria-controls="search-list"
          aria-autocomplete="list"
          aria-activedescendant={s.activeRow ? `sopt-${s.activeRow.i}` : undefined}
          aria-label="Search"
          placeholder={s.phone ? 'Search Trove' : 'Search bookmarks, components, projects'}
          value={s.query}
          onChange={(e) => s.setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          autoComplete="off"
          spellCheck="false"
          enterKeyHint="search"
        />
      </label>
      {s.phone ? (
        <button type="button" className="sq__cancel" onClick={s.closeSearch}>Cancel</button>
      ) : (
        <button type="button" className="sq__esc" onMouseDown={(e) => e.preventDefault()} onClick={s.closeSearch} aria-label="Close search" title="Close">Esc</button>
      )}
    </div>
  );
}

// ---- helpers for rows ----
function Marked({ text, qwords, className }) {
  const ranges = qwords?.length ? highlightRanges(text, qwords) : [];
  if (!ranges.length) return <span className={className}>{text}</span>;
  const parts = [];
  let last = 0;
  ranges.forEach(([a, b], i) => {
    if (a > last) parts.push(<span key={`t${i}`}>{text.slice(last, a)}</span>);
    parts.push(<mark key={`m${i}`} className="srow__hit">{text.slice(a, b)}</mark>);
    last = b;
  });
  if (last < text.length) parts.push(<span key="end">{text.slice(last)}</span>);
  return <span className={className}>{parts}</span>;
}

// Grey details after the name.
function detailOf(e) {
  const item = e.item;
  switch (e.kind) {
    case 'bookmark':
      return (item.tags || []).slice(0, 3).join(' · ') || e.domain;
    case 'component':
      return [item.creator?.name || item.site, e.domain].filter(Boolean).join(' · ');
    case 'open-source':
      return item.description || e.domain;
    case 'folder':
      return `Folder · ${e.stats.bookmarks} bookmark${e.stats.bookmarks === 1 ? '' : 's'}`;
    case 'tag':
      return `${e.count} item${e.count === 1 ? '' : 's'}`;
    default:
      return e.path || '';
  }
}

// The small picture at the start of a row.
function Thumb({ e }) {
  if (e.kind === 'folder') return <span className="srow__thumb srow__thumb--folder"><FolderArt folder={e.folder} /></span>;
  if (e.kind === 'tag') return <span className="srow__thumb srow__thumb--tag">#</span>;
  if (!e.item) return <span className="srow__thumb" />;
  const still = e.item.media?.poster || e.item.media?.image;
  return (
    <span className="srow__thumb" style={still && e.item.media?.bg ? { background: e.item.media.bg } : undefined}>
      {still ? <img src={still} alt="" loading="lazy" decoding="async" /> : <PreviewImage item={e.item} className="card__img" />}
    </span>
  );
}

const isLink = (e) => e && ['bookmark', 'component', 'open-source', 'visual'].includes(e.kind);

function Row({ row, s, qwords, onPress, onRelease }) {
  const e = row.e;
  const on = row.i === s.active;
  return (
    <div
      id={`sopt-${row.i}`}
      role="option"
      aria-selected={on}
      className={`srow${on ? ' is-active' : ''}`}
      onMouseMove={() => !on && s.setActive(row.i)}
      onMouseDown={(ev) => ev.preventDefault()}
      onClick={(ev) => s.activate(row, { show: ev.metaKey || ev.ctrlKey })}
      onPointerDown={() => onPress(row)}
      onPointerUp={onRelease}
      onPointerCancel={onRelease}
      onPointerMove={onRelease}
      onContextMenu={(ev) => s.touch && ev.preventDefault()}
    >
      <Thumb e={e} />
      <span className="srow__text">
        <Marked className="srow__name" text={e.kind === 'tag' ? `#${e.name}` : e.name} qwords={e.kind === 'note' ? [] : qwords} />
        {e.kind === 'note' ? (
          <Marked className="srow__detail" text={`${e.num == null ? '' : `${e.num} · `}${e.text}`} qwords={qwords} />
        ) : (
          <span className="srow__detail">{detailOf(e)}</span>
        )}
      </span>
      {on && !s.touch && <kbd className="srow__enter" aria-hidden="true">↵</kbd>}
    </div>
  );
}

function TagChips({ s, list }) {
  return (
    <div className="stags">
      {list.map((t) => (
        <button key={t.slug} type="button" className="stag" onMouseDown={(e) => e.preventDefault()} onClick={() => s.addChip(t.slug)}>
          {t.name}
          <span className="stag__n num">{t.count}</span>
        </button>
      ))}
    </div>
  );
}

// ---- the window ----
export function SearchPanel() {
  const s = useSearch();
  const listRef = useRef(null);
  const [menu, setMenu] = useState(null); // long-press on touch: { e }
  const press = useRef(null);

  // Keep the highlighted row in view.
  useEffect(() => {
    if (!s.open) return;
    listRef.current?.querySelector('.is-active')?.scrollIntoView?.({ block: 'nearest' });
  }, [s.active, s.open]);

  if (s.phase === 'closed' || !s.results) return null;
  const openCls = s.phase === 'open' ? ' is-open' : '';
  const qwords = s.results.qwords;
  const startPress = (row) => {
    if (!s.touch || !isLink(row.e)) return;
    clearTimeout(press.current);
    press.current = setTimeout(() => setMenu({ e: row.e }), 500);
  };
  const endPress = () => clearTimeout(press.current);
  const mod = isMac ? '⌘' : 'Ctrl';

  return createPortal(
    <>
      <div className={`search-backdrop${openCls}`} onPointerDown={s.closeSearch} aria-hidden="true" />
      <div className={`swin${openCls}${s.phone ? ' swin--sheet' : ''}`} role="dialog" aria-modal="true" aria-label="Search">
        <SearchInput s={s} />
        <div className="swin__body" ref={listRef} id="search-list" role="listbox" aria-label="Results">
          {s.noMatches ? (
            <div className="snone">
              <p className="snone__title">No matches for “{s.query.trim() || s.chips.join(' ')}”</p>
              <p className="snone__hint">Try one word, or pick a tag.</p>
              <TagChips s={s} list={s.tags.slice(0, NONE_TAGS)} />
            </div>
          ) : (
            s.groups.map((g, gi) => (
              <Fragment key={g.name}>
              <div className="sgroup">
                <div className="sgroup__label" role="presentation">
                  <span>{g.name}</span>
                  {g.total != null && <span className="num">{g.total}</span>}
                </div>
                {g.cards ? (
                  <div className="sgo">
                    {g.rows.map((row) => (
                      <div key={row.e.id} id={`sopt-${row.i}`} role="option" aria-selected={row.i === s.active} className={`sgo__card${row.i === s.active ? ' is-active' : ''}`} onMouseMove={() => row.i !== s.active && s.setActive(row.i)} onMouseDown={(e) => e.preventDefault()} onClick={() => s.activate(row)}>
                        <span className="sgo__name">{row.e.name}</span>
                        <span className="sgo__detail">{row.e.detail}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  g.rows.map((row) =>
                    row.kind === 'showAll' ? (
                      <div key="all" id={`sopt-${row.i}`} role="option" aria-selected={row.i === s.active} className={`smore${row.i === s.active ? ' is-active' : ''}`} onMouseMove={() => row.i !== s.active && s.setActive(row.i)} onMouseDown={(e) => e.preventDefault()} onClick={() => s.activate(row)}>
                        Show all {row.total} {row.noun} →
                      </div>
                    ) : (
                      <Row key={row.e.id} row={row} s={s} qwords={g.name === 'Recently opened' ? [] : qwords} onPress={startPress} onRelease={endPress} />
                    )
                  )
                )}
              </div>
                {gi === 0 && s.emptyState && s.tags.length > 0 && (
                  <div className="sgroup">
                    <div className="sgroup__label" role="presentation"><span>Popular tags</span></div>
                    <TagChips s={s} list={s.tags} />
                  </div>
                )}
              </Fragment>
            ))
          )}
        </div>
        {!s.phone && !s.touch && !s.noMatches && (
          <div className="skeys" aria-hidden="true">
            <span><kbd>↑</kbd><kbd>↓</kbd> Move</span>
            <span><kbd>↵</kbd> {s.activeRow?.e?.kind === 'note' ? 'Open at note' : 'Open'}</span>
            <span><kbd>{mod}</kbd><kbd>↵</kbd> Show in Trove</span>
            {!s.emptyState && s.groups.length > 1 && <span><kbd>Tab</kbd> Next group</span>}
          </div>
        )}
      </div>
      {menu && (
        <SheetMenu
          label={menu.e.name}
          onClose={() => setMenu(null)}
          entries={[
            { label: 'Show in Trove', onSelect: () => { setMenu(null); s.activate({ kind: 'entry', e: menu.e }, { show: true }); } },
            { label: 'Copy link', onSelect: () => { navigator.clipboard?.writeText(menu.e.url).catch(() => {}); setMenu(null); } },
          ]}
        />
      )}
    </>,
    document.body
  );
}
