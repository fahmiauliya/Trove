import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { addRecent, buildIndex, clearRecent, getRecent, GROUP_SCOPE, highlightRanges, runSearch, SCOPES, suggest, tagByLabel, topTags } from '../lib/search.js';
import { isMac, modLabel } from '../lib/platform.js';
import { textColors, textFontSize } from './canvas/text.js';
import PreviewImage from './PreviewImage.jsx';
import SiteIcon from './SiteIcon.jsx';
import SheetMenu from './canvas/SheetMenu.jsx';
import { CloseIcon, FolderIcon, SearchIcon, TextIcon } from './Icons.jsx';
import { FolderArt } from './FolderCard.jsx';

// ------------------------------------------------------------
// Search. The header pill widens and becomes the input (SearchField), the
// tabs fade, the page dims, and the results panel hangs 8px under the pill
// (SearchPanel). State lives in SearchProvider so both pieces share it.
// ------------------------------------------------------------
const SearchCtx = createContext(null);
export const useSearch = () => useContext(SearchCtx);
const phoneQuery = () => window.matchMedia('(max-width: 640px)');
const touchQuery = () => window.matchMedia('(hover: none)');
const SCOPED_TABS = ['components', 'open-source', 'visuals'];
const PER_GROUP = 5;

function openSite(url) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function SearchProvider({ tabId, actions, children }) {
  const [open, setOpen] = useState(false);
  const [query, setQueryState] = useState('');
  const [debounced, setDebounced] = useState('');
  const [chips, setChips] = useState([]);
  const [scope, setScope] = useState('all');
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
    setIndex(buildIndex()); // canvas items are read fresh every time
    setRecentIds(getRecent());
    setQueryState('');
    setDebounced('');
    setChips([]);
    setScope(SCOPED_TABS.includes(tabId) ? tabId : 'all');
    setActive(0);
    setOpen(true);
  }, [tabId]);
  const closeSearch = useCallback(() => {
    setOpen(false);
    const el = returnFocus.current;
    requestAnimationFrame(() => {
      const target = el && typeof el.focus === 'function' && document.contains(el) ? el : document.querySelector('.search-button');
      target?.focus({ preventScroll: true });
    });
  }, []);
  const toggleSearch = useCallback(() => (open ? closeSearch() : openSearch()), [open, openSearch, closeSearch]);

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
  useEffect(() => setActive(0), [debounced, chips, scope]);

  const addChip = useCallback((slug) => {
    setChips((c) => (c.includes(slug) ? c : [...c, slug]));
    setQueryState((q) => q.replace(/(?:^|\s)#\S*$/, '').trimEnd());
    inputRef.current?.focus();
  }, []);
  const removeChip = useCallback((slug) => setChips((c) => c.filter((x) => x !== slug)), []);
  const cycleScope = useCallback((dir) => {
    setScope((s) => {
      const i = SCOPES.findIndex((x) => x.id === s);
      return SCOPES[(i + dir + SCOPES.length) % SCOPES.length].id;
    });
  }, []);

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

  // While open: a body class (tabs fade, shortcuts pause), page scroll locked, the field focused.
  useEffect(() => {
    document.body.classList.toggle('is-search', open);
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    return () => {
      clearTimeout(t);
      document.body.style.overflow = prev;
      document.body.classList.remove('is-search');
    };
  }, [open]);

  const results = useMemo(() => (index ? runSearch(index, { query: debounced, chips, scope }) : null), [index, debounced, chips, scope]);
  const emptyState = Boolean(results) && !results.hasQuery;
  const recent = useMemo(() => (index ? recentIds.map((id) => index.byId.get(id)).filter(Boolean) : []), [index, recentIds]);
  const tags = useMemo(() => (index ? topTags(index, 12) : []), [index]);

  // One flat list of rows for the keyboard, plus the groups that render them.
  const { rows, groups } = useMemo(() => {
    const rows = [];
    const groups = [];
    const push = (group, list, extra) => {
      const g = { name: group, rows: [], ...extra };
      for (const r of list) {
        g.rows.push({ ...r, i: rows.length });
        rows.push(g.rows[g.rows.length - 1]);
      }
      groups.push(g);
    };
    if (!results) return { rows, groups };
    if (emptyState) {
      if (recent.length) push('Recent', recent.slice(0, 5).map((e) => ({ kind: 'entry', e })), { clearable: true });
      const top = index.folders.filter((f) => f.folderIds.length === 1);
      if (top.length) push('Folders', top.map((e) => ({ kind: 'entry', e, meta: String(e.stats.bookmarks) })));
      if (index.sections.length) push('Visuals sections', index.sections.map((e) => ({ kind: 'entry', e, meta: String(e.count) })));
      return { rows, groups };
    }
    for (const g of results.groups) {
      const cap = scope === 'all' && g.name !== 'Tags' && g.rows.length > PER_GROUP;
      const list = (cap ? g.rows.slice(0, PER_GROUP) : g.rows).map((r) => ({ kind: 'entry', e: r.e }));
      if (cap) list.push({ kind: 'showAll', e: null, group: g.name, total: g.total, scope: GROUP_SCOPE[g.name] });
      push(g.name, list);
    }
    return { rows, groups };
  }, [results, emptyState, recent, index, scope]);
  const activeRow = rows[active] || null;

  const activate = useCallback(
    (row, { show = false } = {}) => {
      if (!row) return;
      if (row.kind === 'showAll') {
        setScope(row.scope);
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
        default:
          break;
      }
    },
    [actions, addChip, closeSearch]
  );

  const clearRecentAll = useCallback(() => {
    clearRecent();
    setRecentIds([]);
  }, []);

  const value = useMemo(
    () => ({ open, openSearch, closeSearch, query, setQuery, chips, addChip, removeChip, scope, setScope, cycleScope, active, setActive, rows, groups, results, index, emptyState, tags, activeRow, activate, inputRef, actions, phone, touch, clearRecentAll }),
    [open, openSearch, closeSearch, query, setQuery, chips, addChip, removeChip, scope, cycleScope, active, rows, groups, results, index, emptyState, tags, activeRow, activate, actions, phone, touch, clearRecentAll]
  );
  return <SearchCtx.Provider value={value}>{children}</SearchCtx.Provider>;
}

// ---- the input inside the header pill ----
export function SearchField() {
  const s = useSearch();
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
      s.cycleScope(e.shiftKey ? -1 : 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (s.query) s.setQuery('');
      else s.closeSearch();
    } else if (e.key === 'Backspace' && !s.query && s.chips.length) {
      e.preventDefault();
      s.removeChip(s.chips[s.chips.length - 1]);
    }
  }

  return (
    <div className="sfield">
      {s.chips.map((slug) => (
        <button key={slug} type="button" className="sfield__chip" onClick={() => s.removeChip(slug)} aria-label={`Remove tag ${labelOf(slug)}`}>
          #{labelOf(slug)}
          <CloseIcon width={12} height={12} />
        </button>
      ))}
      <input
        ref={s.inputRef}
        className="sfield__input"
        type="search"
        role="combobox"
        aria-expanded="true"
        aria-controls="search-list"
        aria-autocomplete="list"
        aria-activedescendant={s.activeRow ? `sopt-${s.activeRow.i}` : undefined}
        aria-label="Search"
        placeholder="Search Trove…"
        value={s.query}
        onChange={(e) => s.setQuery(e.target.value)}
        onKeyDown={onKeyDown}
        autoComplete="off"
        spellCheck="false"
        enterKeyHint="search"
      />
      <button type="button" className="sfield__close" onClick={s.closeSearch} aria-label="Close search" title="Close · Esc">
        <CloseIcon />
      </button>
    </div>
  );
}

// ---- helpers for rows ----
function Name({ text, qwords }) {
  const ranges = qwords?.length ? highlightRanges(text, qwords) : [];
  if (!ranges.length) return <span className="srow__name">{text}</span>;
  const parts = [];
  let last = 0;
  ranges.forEach(([a, b], i) => {
    if (a > last) parts.push(<span key={`t${i}`}>{text.slice(last, a)}</span>);
    parts.push(<mark key={`m${i}`} className="srow__hit">{text.slice(a, b)}</mark>);
    last = b;
  });
  if (last < text.length) parts.push(<span key="end">{text.slice(last)}</span>);
  return <span className="srow__name">{parts}</span>;
}

function RowIcon({ e }) {
  switch (e.kind) {
    case 'folder':
      return <span className="srow__icon"><FolderIcon /></span>;
    case 'section':
      return <span className="srow__icon"><span className="srow__dot" style={{ background: e.color }} /></span>;
    case 'text':
      return <span className="srow__icon"><TextIcon /></span>;
    case 'tag':
      return <span className="srow__icon srow__icon--hash">#</span>;
    default:
      return <span className="srow__icon"><SiteIcon name={e.name} domain={e.domain} size={16} /></span>;
  }
}

const isLink = (e) => e && ['bookmark', 'component', 'open-source', 'visual'].includes(e.kind);

// ---- the preview column ----
function NoResults({ s }) {
  const suggestion = suggest(s.index, s.query);
  return (
    <div className="sempty">
      <p className="sempty__title">No results for “{s.query.trim()}”.</p>
      {suggestion && (
        <p>
          Did you mean{' '}
          <button type="button" className="link-button sempty__mean" onMouseDown={(e) => e.preventDefault()} onClick={() => s.setQuery(suggestion.name)}>{suggestion.name}</button>?
        </p>
      )}
      {s.tags.length > 0 && (
        <div className="stags stags--empty">
          {s.tags.map((t) => (
            <button key={t.slug} type="button" className="card__tag" onMouseDown={(e) => e.preventDefault()} onClick={() => s.addChip(t.slug)}>#{t.name}</button>
          ))}
        </div>
      )}
      {s.actions.openRequest && (
        <p>
          <button type="button" className="link-button" onClick={() => { s.closeSearch(); s.actions.openRequest(); }}>Request it</button>
        </p>
      )}
    </div>
  );
}

function Preview({ e, onTag, onShow, onOpen, s }) {
  if (!e) return s && !s.emptyState && s.rows.length === 0 ? <NoResults s={s} /> : <p className="spv__hint">Type to search, or use #tag</p>;
  if (isLink(e)) {
    const item = e.item;
    return (
      <div className="spv" key={e.id}>
        <span className="spv__shot"><PreviewImage item={item} className="card__img" lazy={false} /></span>
        <p className="spv__name">{e.name}</p>
        {item.description && <p className="spv__desc">{item.description}</p>}
        {item.tags?.length > 0 && (
          <div className="spv__tags">
            {item.tags.map((t) => (
              <button key={t} type="button" className="card__tag" onClick={() => onTag(t)}>{t}</button>
            ))}
          </div>
        )}
        <p className="spv__domain">{e.domain}</p>
        <div className="spv__actions">
          <a className="button button--dark" href={e.url} target="_blank" rel="noopener noreferrer" onClick={onOpen}>Open site ↗</a>
          <button type="button" className="button button--light" onClick={onShow}>Show in Trove</button>
        </div>
      </div>
    );
  }
  if (e.kind === 'folder') {
    const st = e.stats;
    return (
      <div className="spv" key={e.id}>
        <span className="spv__shot spv__shot--folder"><FolderArt folder={e.folder} /></span>
        <p className="spv__name">{e.name}</p>
        <p className="spv__desc">{st.bookmarks} bookmark{st.bookmarks === 1 ? '' : 's'}{st.folders ? ` · ${st.folders} folder${st.folders === 1 ? '' : 's'}` : ''}</p>
        <div className="spv__actions"><button type="button" className="button button--dark" onClick={onShow}>Open folder</button></div>
      </div>
    );
  }
  if (e.kind === 'section') {
    return (
      <div className="spv" key={e.id}>
        <span className="spv__swatch" style={{ background: e.color }} />
        <p className="spv__name">{e.name}</p>
        <p className="spv__desc">{e.count} item{e.count === 1 ? '' : 's'}</p>
        <div className="spv__actions"><button type="button" className="button button--dark" onClick={onShow}>Jump to section</button></div>
      </div>
    );
  }
  if (e.kind === 'text') {
    const colors = textColors(e.text);
    return (
      <div className="spv" key={e.id}>
        <p className="spv__text" style={{ background: e.text.fill === 'filled' ? colors.bg : 'transparent', color: colors.text, fontSize: Math.min(28, textFontSize(e.text) || 20), fontWeight: e.text.weight || 500, textAlign: e.text.align || 'left' }}>{e.name}</p>
        <div className="spv__actions"><button type="button" className="button button--dark" onClick={onShow}>Jump to text</button></div>
      </div>
    );
  }
  if (e.kind === 'tag') {
    return (
      <div className="spv" key={e.id}>
        <div className="spv__grid">
          {e.items.slice(0, 4).map((x) => (
            <span key={x.id} className="spv__cell"><PreviewImage item={x.item} className="card__img" /></span>
          ))}
        </div>
        <p className="spv__name">#{e.name}</p>
        <p className="spv__desc">{e.count} item{e.count === 1 ? '' : 's'} with this tag</p>
        <div className="spv__actions"><button type="button" className="button button--dark" onClick={onShow}>Filter by #{e.name}</button></div>
      </div>
    );
  }
  if (e.kind === 'tab') return <div className="spv" key={e.id}><p className="spv__name">{e.name}</p><div className="spv__actions"><button type="button" className="button button--dark" onClick={onShow}>Open tab</button></div></div>;
  return null;
}

// ---- the panel under the pill ----
export function SearchPanel() {
  const s = useSearch();
  const listRef = useRef(null);
  const [menu, setMenu] = useState(null); // long-press on touch: { e }
  const press = useRef(null);

  // Keep the highlighted row in view.
  useEffect(() => {
    if (!s.open) return;
    listRef.current?.querySelector('.srow.is-active')?.scrollIntoView?.({ block: 'nearest' });
  }, [s.active, s.open]);

  if (!s.open || !s.results) return null;
  const qwords = s.results.qwords;
  const onTag = (label) => s.addChip(s.index.tagEntries.find((t) => t.name === label)?.slug || label.toLowerCase());
  const showActive = () => (s.activeRow ? s.activate(s.activeRow, { show: true }) : null);
  const startPress = (row) => {
    if (!s.touch || !isLink(row.e)) return;
    clearTimeout(press.current);
    press.current = setTimeout(() => setMenu({ e: row.e }), 500);
  };
  const endPress = () => clearTimeout(press.current);

  const panel = (
    <>
      {!s.phone && <div className="search-backdrop" onPointerDown={s.closeSearch} aria-hidden="true" />}
      <div className={`search-panel${s.phone ? ' search-panel--sheet' : ''}`} role="region" aria-label="Search results">
        <div className="sscopes" role="tablist" aria-label="Search scope">
          {SCOPES.map((sc) => (
            <button key={sc.id} type="button" role="tab" aria-selected={s.scope === sc.id} className={`sscope${s.scope === sc.id ? ' is-active' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => s.setScope(sc.id)}>
              {sc.label}
              <span className="sscope__count num">{s.results.counts[sc.id] ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="search-panel__body">
          <div className="slist" ref={listRef} id="search-list" role="listbox" aria-label="Results">
            {s.groups.map((g) => (
              <div key={g.name} className="sgroup">
                <div className="sgroup__label" role="presentation">
                  <span>{g.name}</span>
                  {g.clearable && (
                    <button type="button" className="sgroup__clear" onMouseDown={(e) => e.preventDefault()} onClick={s.clearRecentAll}>Clear</button>
                  )}
                </div>
                {g.rows.map((row) =>
                  row.kind === 'showAll' ? (
                    <div key={`all-${g.name}`} id={`sopt-${row.i}`} role="option" aria-selected={row.i === s.active} className={`srow srow--more${row.i === s.active ? ' is-active' : ''}`} onMouseMove={() => s.setActive(row.i)} onMouseDown={(e) => e.preventDefault()} onClick={() => s.activate(row)}>
                      <span className="srow__name">Show all {row.total} in {g.name} →</span>
                    </div>
                  ) : (
                    <div
                      key={row.e.id}
                      id={`sopt-${row.i}`}
                      role="option"
                      aria-selected={row.i === s.active}
                      className={`srow${row.i === s.active ? ' is-active' : ''}`}
                      onMouseMove={() => s.setActive(row.i)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => s.activate(row)}
                      onPointerDown={() => startPress(row)}
                      onPointerUp={endPress}
                      onPointerCancel={endPress}
                      onPointerMove={endPress}
                      onContextMenu={(e) => s.touch && e.preventDefault()}
                    >
                      <RowIcon e={row.e} />
                      <Name text={row.e.kind === 'tag' ? `#${row.e.name}` : row.e.name} qwords={g.name === 'Recent' || g.name === 'Jump to' ? [] : qwords} />
                      <span className="srow__path">{row.meta ?? row.e.path}</span>
                    </div>
                  )
                )}
              </div>
            ))}
            {s.emptyState && s.tags.length > 0 && (
              <div className="sgroup">
                <div className="sgroup__label" role="presentation"><span>Tags</span></div>
                <div className="stags">
                  {s.tags.map((t) => (
                    <button key={t.slug} type="button" className="card__tag" onMouseDown={(e) => e.preventDefault()} onClick={() => s.addChip(t.slug)}>#{t.name} <span className="stags__count">{t.count}</span></button>
                  ))}
                </div>
              </div>
            )}
            {!s.emptyState && s.rows.length === 0 && (
              <div className="sempty-list">
                <NoResults s={s} />
              </div>
            )}
          </div>
          {!s.phone && (
            <div className="spreview">
              <Preview e={s.activeRow?.kind === 'entry' ? s.activeRow.e : null} s={s} onTag={onTag} onShow={showActive} onOpen={() => { if (s.activeRow?.e) addRecent(s.activeRow.e.id); s.closeSearch(); }} />
            </div>
          )}
        </div>

        <div className="skeys hide-on-touch" aria-hidden="true">
          <span><kbd>↑↓</kbd> Navigate</span>
          <span><kbd>↵</kbd> Open</span>
          <span><kbd>{isMac ? '⌘↵' : 'Ctrl ↵'}</kbd> Show in Trove</span>
          <span><kbd>Tab</kbd> Scope</span>
          <span><kbd>Esc</kbd> Close</span>
        </div>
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
    </>
  );
  return createPortal(panel, document.body);
}
