import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { tabs } from './data/references.js';
import { flattenItems, folderPath, hashFor, isTree, parseHash, tagLabel, tagSlug } from './lib/references.js';
import { EMPTY_FILTER, bookmarksUnder, clearFilterParams, isFiltering, popLast, readFilter, typeCounts, writeFilter } from './lib/bookmarkFilters.js';
import { TagFilterContext } from './components/Card.jsx';
import { CloseIcon } from './components/Icons.jsx';
import Intro from './components/Intro.jsx';
import ReferenceSection from './components/ReferenceSection.jsx';
import BookmarksView from './components/BookmarksView.jsx';
import ComponentsGrid from './components/ComponentsGrid.jsx';
import Footer from './components/Footer.jsx';
import { SearchProvider } from './components/Search.jsx';
import { requestCanvasFocus } from './lib/canvasFocus.js';
import LogoPreview from './components/LogoPreview.jsx';
import RandomDialog from './components/RandomDialog.jsx';
import TopBar, { PageTypeTabs } from './components/TopBar.jsx';
import BookmarksSidebar from './components/BookmarksSidebar.jsx';
import BottomBar from './components/BottomBar.jsx';
import DonateWindow from './components/DonateWindow.jsx';
import SubmitWindow from './components/SubmitWindow.jsx';
import OpenSourceView from './components/OpenSourceView.jsx';
import ComingSoon from './components/ComingSoon.jsx';
import NotFound from './components/NotFound.jsx';
import { NAV_EVENT, bookmarkPath, navigate, parseBookmarkPath, takeGridReturn } from './lib/bookmarkRoute.js';
import { parseUpdatesPath, readKind } from './lib/updates.js';

// The bookmark page (/bookmarks/<id>) loads on its own, so the tabs' first load stays as it was.
const BookmarkPage = lazy(() => import('./components/BookmarkPage.jsx'));
// The Visuals board is locked for now (`locked` in references.js); its code stays and
// only loads once the tab is opened again.
const VisualsCanvas = lazy(() => import('./components/canvas/VisualsCanvas.jsx'));
// What's new (/whats-new, /whats-new/<id>) loads on its own too.
const WhatsNew = lazy(() => import('./components/WhatsNew.jsx'));

const readUpdates = () => {
  const r = parseUpdatesPath(window.location.pathname);
  return r && { id: r.id, kind: readKind(window.location.search) };
};

// Any address the site has no page for (the tabs live on "/" with a hash).
const readMissing = () => {
  const path = window.location.pathname;
  return !(path === '/' || path === '/index.html' || parseBookmarkPath(path) || parseUpdatesPath(path));
};

const allItems = flattenItems();

export default function App() {
  // Dev-only logo preview at /#logo.
  const [logoPreview, setLogoPreview] = useState(() => import.meta.env.DEV && window.location.hash === '#logo');
  useEffect(() => {
    const on = () => setLogoPreview(import.meta.env.DEV && window.location.hash === '#logo');
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  // The active tab and bookmark folder follow the URL hash
  // (#bookmarks, #bookmarks/galleries/awards, #components, ...).
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  // A bookmark's own page: /bookmarks/<id> (null on the tabs).
  const [pageId, setPageId] = useState(() => parseBookmarkPath(window.location.pathname));
  const pageIdRef = useRef(pageId);
  pageIdRef.current = pageId;
  // What's new: { id, kind } on /whats-new (id null for the list), else null.
  const [updates, setUpdates] = useState(readUpdates);
  const updatesRef = useRef(updates);
  updatesRef.current = updates;
  // A path with no page: the 404 page, in the same shell.
  const [missing, setMissing] = useState(readMissing);
  const missingRef = useRef(missing);
  missingRef.current = missing;
  const tabId = route.tabId;
  const [dialog, setDialog] = useState(null); // null | 'random' | 'donate' | 'submit'
  // Tag filter for the current tab, mirrored in the URL as ?tag=slug.
  // (The Bookmarks tab reads ?tag= as one of its own tag filters instead.)
  const [tag, setTagState] = useState(() => (parseHash(window.location.hash).tabId === 'bookmarks' ? null : new URLSearchParams(window.location.search).get('tag') || null));
  // Bookmarks filters (page types, tags, sort), mirrored in the URL as
  // ?type=landing,pricing&tags=grid,3d&sort=oldest.
  const [bmFilter, setBmFilterState] = useState(() => (parseHash(window.location.hash).tabId === 'bookmarks' ? readFilter(window.location.search) : EMPTY_FILTER));
  const bmFilterRef = useRef(bmFilter);
  const setBmFilter = useCallback((next) => {
    const value = typeof next === 'function' ? next(bmFilterRef.current) : next;
    bmFilterRef.current = value;
    setBmFilterState(value);
    window.history.replaceState(null, '', writeFilter(window.location.href, value));
  }, []);
  useEffect(() => {
    // Rewrite an old ?tag= link to the Bookmarks form once.
    if (isFiltering(bmFilterRef.current)) window.history.replaceState(null, '', writeFilter(window.location.href, bmFilterRef.current));
  }, []);
  const setTag = useCallback((slug) => {
    setTagState(slug);
    const url = new URL(window.location.href);
    if (slug) url.searchParams.set('tag', slug);
    else url.searchParams.delete('tag');
    window.history.replaceState(null, '', url);
  }, []);
  const contentRef = useRef(null);

  const tab = tabs.find((t) => t.id === tabId) || tabs[0];
  const locked = Boolean(tab.locked);
  const isCanvas = tab.id === 'visuals' && !locked;

  // The Visuals canvas fills the window: lock page scrolling while it's shown.
  useEffect(() => {
    document.body.classList.toggle('is-canvas', isCanvas);
    return () => document.body.classList.remove('is-canvas');
  }, [isCanvas]);

  // Items for the current tab, already flattened and tagged.
  const itemsBySection = useMemo(() => {
    const map = new Map();
    for (const item of allItems) {
      if (item.tabId !== tab.id) continue;
      if (!map.has(item.sectionId)) map.set(item.sectionId, []);
      map.get(item.sectionId).push(item);
    }
    return map;
  }, [tab]);

  // From a bookmark page back to the tabs: the address becomes "/" (plus the hash
  // that follows), so the hash routing below works as before.
  const leavePage = useCallback(() => {
    if (!pageIdRef.current && !updatesRef.current && !missingRef.current) return;
    window.history.pushState(null, '', `/${window.location.hash || '#bookmarks'}`);
    pageIdRef.current = null;
    setPageId(null);
    updatesRef.current = null;
    setUpdates(null);
    missingRef.current = false;
    setMissing(false);
  }, []);

  // Switch tab: update the hash (so back/forward works) and jump to the list
  // if the reader has already scrolled past the intro.
  const selectTab = useCallback((id) => {
    // eslint-disable-next-line no-use-before-define
    const target = tabs.some((t) => t.id === id) ? id : tabs[0].id;
    leavePage();
    setTag(null);
    bmFilterRef.current = EMPTY_FILTER;
    setBmFilterState(EMPTY_FILTER);
    const clean = new URL(clearFilterParams(window.location.href));
    clean.searchParams.delete('page');
    clean.searchParams.delete('per');
    window.history.replaceState(null, '', clean);
    const next = hashFor(target);
    if (window.location.hash !== next) {
      window.location.hash = next;
    } else {
      setRoute(parseHash(next));
    }
    if (window.scrollY > 0) window.scrollTo({ top: 0 });
  }, []);

  // Open a bookmark folder (ids from the root; [] is the root). The hash
  // changes so back/forward and refresh return to the same folder. If the
  // reader has scrolled past the intro, the grid stays at the top of the view.
  const openFolder = useCallback(
    (folderIds) => {
      const next = hashFor(tab.id, folderIds);
      if (window.location.hash !== next) window.location.hash = next;
      // Keep the breadcrumb row where it is; only when it sits above the view
      // (under or past the pills) scroll it smoothly back into place.
      const crumbs = document.querySelector('.crumbs');
      if (crumbs) {
        const top = crumbs.getBoundingClientRect().top;
        if (top < 64) window.scrollTo({ top: window.scrollY + top - 112, behavior: 'smooth' });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tabId]
  );

  // Hash -> state (handles back/forward and direct links). The old #websites
  // hash is rewritten to #bookmarks so older links keep working.
  useEffect(() => {
    const sync = () => {
      const next = parseHash(window.location.hash);
      if (next.legacy) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${hashFor(next.tabId, next.folderIds)}`);
      setRoute(next);
    };
    sync();
    window.addEventListener('hashchange', sync);
    // Moving between the tabs and a bookmark page (pushState, and the browser's back
    // and forward): the page id, the folder and the Bookmarks filters follow the address.
    const syncPath = () => {
      const id = parseBookmarkPath(window.location.pathname);
      pageIdRef.current = id;
      setPageId(id);
      const u = readUpdates();
      updatesRef.current = u;
      setUpdates(u);
      const m = readMissing();
      missingRef.current = m;
      setMissing(m);
      if (id || u || m) return;
      sync();
      const next = parseHash(window.location.hash);
      if (next.tabId === 'bookmarks') {
        const f = readFilter(window.location.search);
        bmFilterRef.current = f;
        setBmFilterState(f);
      }
    };
    window.addEventListener('popstate', syncPath);
    window.addEventListener(NAV_EVENT, syncPath);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', syncPath);
      window.removeEventListener(NAV_EVENT, syncPath);
    };
  }, []);

  // Back on the grid from a bookmark page: the same scroll spot, and a brief ring on
  // the card the page was opened from.
  const wasPage = useRef(pageId);
  useLayoutEffect(() => {
    const from = wasPage.current;
    wasPage.current = pageId;
    if (!from || pageId) return;
    const back = takeGridReturn();
    if (!back) return;
    window.scrollTo({ top: back.y });
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-key="${CSS.escape(back.key)}"]`);
      if (!el) return;
      el.classList.add('is-back');
      setTimeout(() => el.classList.remove('is-back'), 600);
    });
  }, [pageId]);

  // Page title: "Galleries / Awards · Bookmarks · Trove", "Components · Trove", …
  const folderNames = useMemo(() => (isTree(tab) ? route.folderIds.map((id, i) => {
    let nodes = tab.children;
    for (let k = 0; k < i; k += 1) nodes = nodes.find((n) => n.id === route.folderIds[k])?.children || [];
    return nodes.find((n) => n.id === id)?.name || id;
  }) : []), [tab, route.folderIds]);
  useEffect(() => {
    if (pageId || updates || missing) return;
    document.title = [folderNames.length ? folderNames.join(' / ') : null, tab.label, 'Trove'].filter(Boolean).join(' · ');
  }, [tab, folderNames, pageId, updates, missing]);

  // Keyboard shortcuts.
  useEffect(() => {
    function onKeyDown(e) {
      const mod = e.metaKey || e.ctrlKey;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) || e.target?.isContentEditable;

      if (mod && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setDialog('random');
        return;
      }
      if (e.key === 'Escape') {
        if (dialog) setDialog(null);
        else if (pageIdRef.current || updatesRef.current || missingRef.current) return; // the bookmark page handles its own Esc
        else if (tab.id === 'bookmarks' && isFiltering(bmFilterRef.current) && !document.querySelector('.bsheet-root, .cmenu')) setBmFilter(popLast(bmFilterRef.current));
        else if (tag && !e.target?.closest?.('[data-canvas]')) setTag(null);
        return;
      }
      // 1–4 switch tabs, except while typing or while the Visuals canvas has focus.
      // Canvas menus and popovers render in portals, so check for them too.
      const inCanvas = Boolean(e.target?.closest?.('[data-canvas], .cmenu, .sheet-backdrop, .color-pop, .info-pop'));
      const searching = document.body.classList.contains('is-search');
      if (!mod && !e.altKey && /^[1-4]$/.test(e.key) && !typing && !dialog && !inCanvas && !searching) {
        const next = tabs[Number(e.key) - 1];
        if (next && !next.locked) selectTab(next.id);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialog, selectTab, tag, setTag, tab.id, setBmFilter]);

  function goHome() {
    selectTab(tabs[0].id);
    window.scrollTo({ top: 0 });
  }

  const closeDialog = () => setDialog(null);

  // ---- search actions ----
  // "Show in Trove": go to the item's tab (and folder), scroll its card into
  // view and pulse a ring around it. Visuals items jump on the canvas instead.
  // ?show=<bookmark id> with a #bookmarks/… hash does the same on load (the bookmark
  // extension's "See it in Trove" link); the parameter is removed afterwards.
  const pendingShow = useRef(null);
  if (pendingShow.current === null) {
    const url = new URL(window.location.href);
    const show = url.searchParams.get('show');
    pendingShow.current = '';
    if (show) {
      const r = parseHash(window.location.hash);
      if (r.tabId === 'bookmarks') pendingShow.current = `bookmarks/${[...r.folderIds, show].join('/')}`;
      url.searchParams.delete('show');
      window.history.replaceState(null, '', url);
    }
  }
  const revealPending = useCallback(() => {
    const key = pendingShow.current;
    if (!key) return;
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-key="${CSS.escape(key)}"]`);
      if (!el) return;
      pendingShow.current = null;
      el.scrollIntoView({ block: 'center' });
      el.classList.add('is-pulse');
      setTimeout(() => el.classList.remove('is-pulse'), 1200);
    });
  }, []);
  useEffect(() => {
    revealPending();
  }, [route, revealPending]);
  const goToFolder = useCallback((ids) => {
    leavePage();
    const next = hashFor('bookmarks', ids);
    if (window.location.hash !== next) window.location.hash = next;
    window.scrollTo({ top: 0 });
  }, []);
  const focusCanvas = useCallback((canvasId) => {
    if (tabs.find((t) => t.id === 'visuals')?.locked) return;
    leavePage();
    requestCanvasFocus(canvasId, isCanvas);
    if (!isCanvas) window.location.hash = hashFor('visuals');
  }, [isCanvas, leavePage]);
  const showItem = useCallback(
    (entry) => {
      if (entry.kind === 'visual') {
        focusCanvas(entry.canvasId);
        return;
      }
      leavePage();
      setTag(null);
      if (entry.kind === 'bookmark') setBmFilter((f) => ({ ...EMPTY_FILTER, sort: f.sort }));
      pendingShow.current = entry.item.key;
      const next = entry.kind === 'bookmark' ? hashFor('bookmarks', entry.folderIds) : hashFor(entry.tabId);
      if (window.location.hash !== next) window.location.hash = next;
      else revealPending();
    },
    [focusCanvas, revealPending, setTag, setBmFilter, leavePage]
  );
  const revealItem = useCallback(
    (item) => {
      setTag(null);
      if (item.tabId === 'bookmarks') setBmFilter((f) => ({ ...EMPTY_FILTER, sort: f.sort }));
      pendingShow.current = item.key;
      const next = item.tabId === 'bookmarks' ? hashFor('bookmarks', item.folderIds || []) : hashFor(item.tabId);
      if (window.location.hash !== next) window.location.hash = next;
      else revealPending();
    },
    [revealPending, setTag, setBmFilter]
  );
  // Search's "In your notes": the bookmark page, at that note.
  const openNote = useCallback((entry) => {
    navigate(bookmarkPath(entry.bookmarkId, entry.noteRef));
    window.scrollTo({ top: 0 });
  }, []);
  const searchActions = useMemo(() => ({ selectTab, goToFolder, focusCanvas, showItem, openNote, openRequest: () => setDialog('submit') }), [selectTab, goToFolder, focusCanvas, showItem, openNote]);

  // Sections of the current tab, filtered by the active tag (empty ones hidden).
  const sections = (tab.sections || [])
    .map((section) => ({ section, items: (itemsBySection.get(section.id) || []).filter((it) => !tag || (it.tags || []).some((t) => tagSlug(t) === tag)) }))
    .filter(({ items }) => items.length > 0);

  // Push the page down while the filter chip is shown.
  useEffect(() => {
    document.body.classList.toggle('has-filter', Boolean(tag) && !isCanvas && !locked && !isTree(tab) && tab.id !== 'components' && tab.id !== 'open-source');
    return () => document.body.classList.remove('has-filter');
  }, [tag, isCanvas, locked, tab]);

  // Bookmarks, Components and Open Source sit on a #f9f9f9 page with white raised
  // cards and rows (Figma, 18 Dec); Visuals keeps its own board.
  useEffect(() => {
    const grey = !isCanvas && ['bookmarks', 'components', 'open-source'].includes(tab.id);
    document.body.classList.toggle('is-grey', grey);
    return () => document.body.classList.remove('is-grey');
  }, [isCanvas, tab]);

  // Every page is a v2 page: the top bar sits in the page, the tabs float at the bottom.
  useEffect(() => {
    document.body.classList.add('is-v2');
    return () => document.body.classList.remove('is-v2');
  }, []);

  // The page types for the Bookmarks top bar: counts in the current folder.
  const typeScope = useMemo(() => {
    if (!isTree(tab)) return [];
    const path = folderPath(tab, route.folderIds);
    return bookmarksUnder(path.length ? path[path.length - 1] : tab);
  }, [tab, route.folderIds]);
  const pickType = useCallback((id) => setBmFilter((f) => {
    const only = f.types.length === 1 && f.types[0] === id;
    const order = f.order.filter((x) => !x.startsWith('type:'));
    return only ? { ...f, types: [], order } : { ...f, types: [id], order: [...order, `type:${id}`] };
  }), [setBmFilter]);
  const allTypes = useCallback(() => setBmFilter((f) => ({ ...f, types: [], order: f.order.filter((x) => !x.startsWith('type:')) })), [setBmFilter]);

  if (logoPreview) return <LogoPreview />;

  // The pages outside the tabs (What's new, a missing page): Back in the top bar, the
  // footer and the floating tabs, as on a bookmark's page. Back on the What's new list
  // and on a missing page goes to the Bookmarks home; on one entry, to the list.
  if (updates || missing) {
    const toHome = { href: '/#bookmarks', onClick: () => selectTab('bookmarks') };
    const toList = {
      href: '/whats-new',
      onClick: () => {
        if (window.history.state?.fromList) window.history.back();
        else {
          navigate('/whats-new');
          window.scrollTo({ top: 0 });
        }
      },
    };
    return (
      <SearchProvider tabId="bookmarks" actions={searchActions}>
        <TopBar back={updates?.id ? toList : toHome} activeTab={null} onSelectTab={selectTab} onDonate={() => setDialog('donate')} onSubmit={() => setDialog('submit')} />
        {updates ? (
          <Suspense fallback={null}>
            <WhatsNew id={updates.id} kind={updates.kind} back={updates.id ? toList : toHome} />
          </Suspense>
        ) : (
          <NotFound onHome={() => selectTab('bookmarks')} />
        )}
        <Footer className={updates && !updates.id ? 'footer--with-sidebar' : ''} />
        <BottomBar activeTab={null} onSelectTab={selectTab} />
        <DonateWindow open={dialog === 'donate'} onClose={closeDialog} />
        <SubmitWindow open={dialog === 'submit'} onClose={closeDialog} />
      </SearchProvider>
    );
  }

  if (pageId) {
    // The v2 bookmark page: its own top bar (Back, Donate, Submit), the footer and the
    // floating tabs, as on the Bookmarks home.
    return (
      <SearchProvider tabId="bookmarks" actions={searchActions}>
        <Suspense fallback={null}>
          <BookmarkPage key={pageId} id={pageId} onNavigate={(url) => navigate(url)} onSelectTab={selectTab} onDonate={() => setDialog('donate')} onSubmit={() => setDialog('submit')} />
          <Footer />
        </Suspense>
        <BottomBar activeTab="bookmarks" onSelectTab={selectTab} />
        <DonateWindow open={dialog === 'donate'} onClose={closeDialog} />
        <SubmitWindow open={dialog === 'submit'} onClose={closeDialog} />
      </SearchProvider>
    );
  }

  return (
    <TagFilterContext.Provider value={{ tag, setTag }}>
      <SearchProvider tabId={tab.id} actions={searchActions}>
      {/* The Visuals board shows the same top bar, floating over the board (Figma 352:8300). */}
      <TopBar onLogo={goHome} activeTab={tab.id} onSelectTab={selectTab} onDonate={() => setDialog('donate')} onSubmit={() => setDialog('submit')}>
        {isTree(tab) && <PageTypeTabs filter={bmFilter} counts={typeCounts(typeScope, bmFilter)} onPick={pickType} onAll={allTypes} />}
      </TopBar>

      <main className={isTree(tab) ? 'main--bookmarks' : undefined}>
        {!isCanvas && !locked && !isTree(tab) && <Intro />}

        <div ref={contentRef} className="content-anchor" />

        {tag && !isCanvas && !locked && !isTree(tab) && tab.id !== 'components' && tab.id !== 'open-source' && (
          <div className="tag-chip floating" role="status">
            <span>
              Tag: <strong className="tag-chip__name">{tagLabel(tag)}</strong>
            </span>
            <button type="button" className="icon-button" onClick={() => setTag(null)} aria-label="Clear tag filter (Esc)" title="Clear filter (Esc)">
              <CloseIcon width={14} height={14} />
            </button>
          </div>
        )}

        {locked ? (
          <ComingSoon tab={tab} onSelectTab={selectTab} />
        ) : isCanvas ? (
          <Suspense fallback={null}>
            <VisualsCanvas />
          </Suspense>
        ) : (
          <div className="content container--wide">
            {isTree(tab) ? (
              <div className="bm-layout">
                <BookmarksSidebar filter={bmFilter} counts={typeCounts(typeScope, bmFilter)} onPick={pickType} onAll={allTypes} />
                <BookmarksView tab={tab} folderIds={route.folderIds} filter={bmFilter} setFilter={setBmFilter} onOpenFolder={openFolder} onReveal={revealItem} />
              </div>
            ) : tab.id === 'components' ? (
              <ComponentsGrid items={(tab.sections || []).flatMap((section) => itemsBySection.get(section.id) || [])} />
            ) : tab.id === 'open-source' ? (
              <OpenSourceView tab={tab} itemsBySection={itemsBySection} />
            ) : (
              <>
                {sections.map(({ section, items }) => (
                  <ReferenceSection key={section.id} section={section} items={items} />
                ))}
                {sections.length === 0 && <p className="content__empty">No references with this tag in {tab.label}.</p>}
              </>
            )}
          </div>
        )}
      </main>

      {!isCanvas && <Footer className={!locked && (isTree(tab) || tab.id === 'components' || tab.id === 'open-source') ? 'footer--with-sidebar' : ''} />}

      <BottomBar activeTab={tab.id} onSelectTab={selectTab} />

      <RandomDialog open={dialog === 'random'} onClose={closeDialog} />
      <DonateWindow open={dialog === 'donate'} onClose={closeDialog} />
      <SubmitWindow open={dialog === 'submit'} onClose={closeDialog} />
      </SearchProvider>
    </TagFilterContext.Provider>
  );
}
