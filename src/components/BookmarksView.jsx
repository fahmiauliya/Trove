import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BookmarkTile, { copyLink, downloadImage, placeActs } from './BookmarkTile.jsx';
import { pictureLayouts } from '../lib/bookmarkPicture.js';
import BottomSheet from './BottomSheet.jsx';
import { FolderArt } from './FolderCard.jsx';
import { preloadItems } from './PreviewImage.jsx';
import { ActiveTags, EmptyResult, FiltersButton, FiltersPanel, FiltersSheetBody, PhoneTypeRow, SortMenu, TypePills } from './BookmarkFilters.jsx';
import { CheckIcon16, DownloadIcon, LinkIcon, OpenIcon, XIcon16 } from './BookmarkIcons.jsx';
import { linkEntries, useCardMenu } from './CardMenu.jsx';
import { countItems, folderChildren, folderCountLabel, folderPath, isFolder, itemForNode, tagLabel, walkBookmarks } from '../lib/references.js';
import { activeCount, bookmarksUnder, clearAll, clearTypes, indexOrder, isFiltering, matches, pageTypeOf, sortItems, tagCounts, toggle, typeCounts, typeLabel } from '../lib/bookmarkFilters.js';
import { useRowHeightCheck } from '../lib/layoutChecks.js';
import { openBookmarkAt } from '../lib/bookmarkRoute.js';
import { lastPicked, pickHref, pickPool, pickRandom, pickSource, rememberPick, shownItems } from '../lib/randomPick.js';
import { RandomButton } from './RandomButton.jsx';
// Tailwind for the shadcn/ui components (src/components/ui): this tab only.
import '../styles/bookmarks.css';

// The Bookmarks tab (v3: tall cards on shadcn/ui).
//
// Row 1: the breadcrumb (Bookmarks / Galleries / Awards, every part clickable) on
// the left; the count, Filters and Sort on the right. Row 2: All plus 13 page-type
// pills (several can be on). With tags on, a row of black chips and Clear all.
// Filters opens an inline panel on desktop and tablet and a bottom sheet on phones.
//
// Without filters the current folder shows its subfolders as compact tiles, then its
// own bookmarks. With any filter on, every bookmark in the folder at any depth that
// matches is listed in one grid and each card says which folder it is in. Filters
// live in the URL (?type=…&tags=…&sort=oldest), the folder in the hash.

const phoneQuery = '(max-width: 640px)';

// Sonner (the "Link copied" toast) loads on the first copy, so it is not in the
// first bundle. Both modules come in one go; later copies reuse them.
let toastModules = null;
const loadToast = () => {
  toastModules = toastModules || Promise.all([import('sonner'), import('@/components/ui/sonner')]).then(([s, ui]) => ({ toast: s.toast, Toaster: ui.Toaster }));
  return toastModules;
};
const isPhone = () => typeof matchMedia !== 'undefined' && matchMedia(phoneQuery).matches;
const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// Every folder under the tab as { ids, name, count }, depth first.
function allFolders(tab) {
  const out = [];
  const visit = (nodes, ids) => {
    for (const n of nodes || []) {
      if (!isFolder(n)) continue;
      const next = [...ids, n.id];
      out.push({ ids: next, name: n.name, count: [...walkBookmarks(n.children)].length });
      visit(n.children, next);
    }
  };
  visit(tab.children, []);
  return out;
}

// Tiles rise 8px and fade in once, when they first scroll into view: 220ms, 24ms
// apart, at most 8 staggered. With reduced motion, one 120ms fade.
function useRise(ref, key) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const tiles = [...root.querySelectorAll('.bm, .bm-ftile')];
    if (typeof IntersectionObserver === 'undefined') {
      tiles.forEach((t) => t.classList.add('is-in'));
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        let k = 0;
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.style.animationDelay = `${Math.min(k, 8) * 24}ms`;
          e.target.classList.add('is-in');
          io.unobserve(e.target);
          k += 1;
        }
      },
      { rootMargin: '0px 0px 64px 0px' }
    );
    tiles.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, [ref, key]);
}

function FolderTile({ folder, onOpen }) {
  const count = folderCountLabel(folder);
  const timer = useRef(null);
  const warm = () => preloadItems([...walkBookmarks(folder.children)].map(({ node }) => itemForNode(node)).filter(Boolean));
  return (
    <button
      type="button"
      className="bm-ftile"
      onClick={onOpen}
      onPointerEnter={() => {
        clearTimeout(timer.current);
        timer.current = setTimeout(warm, 120);
      }}
      onPointerLeave={() => clearTimeout(timer.current)}
      onFocus={warm}
      aria-label={`${folder.name} folder, ${count}`}
    >
      <span className="bm-ftile__art">
        <FolderArt folder={folder} />
      </span>
      <span className="bm-ftile__text">
        <span className="bm-ftile__name">{folder.name}</span>
        <span className="bm-ftile__count">{count}</span>
      </span>
    </button>
  );
}

// The sheet's small picture: the best one, else the next that loads.
function SheetThumb({ item }) {
  const srcs = pictureLayouts(item).map((l) => l.srcs[0]);
  const [k, setK] = useState(0);
  if (k >= srcs.length) return <span className="bm-sheet-site__none" aria-hidden="true" />;
  return <img src={srcs[k]} alt="" width={64} height={40} onError={() => setK(k + 1)} />;
}

// Phones: the ⋯ sheet for one bookmark: the site (its picture from the top, name
// and address) with a close button, then Copy link, Download image and Open site.
function ActionSheetBody({ item, onCopy, onClose }) {
  return (
    <>
      <div className="bm-sheet-site">
        <SheetThumb item={item} />
        <div>
          <strong>{item.name}</strong>
          <span>{item.domain}</span>
        </div>
        <button type="button" className="bsheet__close" onClick={onClose} aria-label="Close">
          <XIcon16 width={16} height={16} />
        </button>
      </div>
      <div className="bm-alist" role="menu" aria-label={`Actions for ${item.name}`}>
        <button type="button" className="bm-menu__item" role="menuitem" onClick={onCopy} data-autofocus>
          <LinkIcon />
          Copy link
        </button>
        <button
          type="button"
          className="bm-menu__item"
          role="menuitem"
          onClick={() => {
            downloadImage(item);
            onClose();
          }}
        >
          <DownloadIcon />
          Download image
        </button>
        <a className="bm-menu__item" role="menuitem" href={item.url} target="_blank" rel="noopener noreferrer" onClick={onClose}>
          <OpenIcon />
          Open site
        </a>
      </div>
    </>
  );
}
export default function BookmarksView({ tab, folderIds, filter, setFilter, onOpenFolder, onReveal }) {
  const gridRef = useRef(null);
  const regionRef = useRef(null);
  const { openMenu, element: menuEl } = useCardMenu();
  const [panel, setPanel] = useState(false);
  const [sheet, setSheet] = useState(null); // null | 'filters' | { item }
  const [phone, setPhone] = useState(isPhone);

  useMemo(() => indexOrder(tab.children), [tab]);
  const path = folderPath(tab, folderIds);
  const current = path.length ? path[path.length - 1] : tab;
  const parts = [{ id: null, name: tab.label }, ...path];
  const filtering = isFiltering(filter);
  const scope = useMemo(() => bookmarksUnder(current), [current]);
  const folders = filtering ? [] : folderChildren(current);
  // The grid's list.
  const items = sortItems(shownItems(current, filter), filter.sort);
  const total = current === tab ? countItems(tab) : scope.length;
  const countText = filtering ? `${items.length} of ${total} bookmark${total === 1 ? '' : 's'}` : current === tab ? `${total} bookmarks` : folderCountLabel(current);
  const tagsInScope = useMemo(() => tagCounts(scope), [scope]);
  const typeCountsNow = typeCounts(scope, filter);
  const folderList = useMemo(() => allFolders(tab), [tab]);
  const n = activeCount(filter);

  // Warm the top-level folders' screenshots when the browser is idle.
  useEffect(() => {
    const warm = folderChildren(tab).flatMap((f) => [...walkBookmarks(f.children)].map(({ node }) => itemForNode(node))).filter(Boolean);
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 800));
    const id = idle(() => preloadItems(warm));
    return () => (window.cancelIdleCallback || clearTimeout)(id);
  }, [tab]);

  // The action group follows the nav while the page scrolls under a hovered or focused tile.
  useEffect(() => {
    const onScroll = () => document.querySelectorAll('.bm:hover, .bm:focus-within').forEach(placeActs);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Moving to a phone width closes the desktop panel, and back.
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return undefined;
    const mq = matchMedia(phoneQuery);
    const on = () => {
      setPhone(mq.matches);
      if (mq.matches) setPanel(false);
      else setSheet((s) => (s === 'filters' ? null : s));
    };
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const viewKey = JSON.stringify([folderIds, filter.types, filter.tags, filter.sort]);
  const folderKey = folderIds.join('/');

  const on = useMemo(
    () => ({
      toggleType: (id) => setFilter((f) => toggle(f, 'type', id)),
      allTypes: () => setFilter((f) => clearTypes(f)),
      toggleTag: (slug) => setFilter((f) => toggle(f, 'tag', slug)),
      clear: () => setFilter((f) => clearAll(f)),
      sort: (s) => setFilter((f) => ({ ...f, sort: s })),
      openFolder: (ids) => onOpenFolder(ids),
    }),
    [setFilter, onOpenFolder]
  );

  // Random: any bookmark under this folder (inside its folders too) that matches the
  // filter, never the last one picked; the page opens once the dice lands.
  const pool = filtering ? items : pickPool(current, filter);
  const pickFrom = pickSource(filter, current === tab ? null : current.name);
  const randomTip = pool.length ? `Random from ${pickFrom}` : filtering ? 'Nothing to pick. Clear a filter.' : 'Nothing to pick here.';
  const onRandom = () => {
    const item = pickRandom(pool, lastPicked());
    if (!item) return null;
    rememberPick(item.key);
    const href = pickHref(item, folderIds, filter);
    return () => openBookmarkAt(item, href);
  };

  const openFilters = () => {
    if (isPhone()) setSheet('filters');
    else setPanel((p) => !p);
  };
  const openSheet = useCallback((item) => setSheet({ item }), []);
  const menuFor = useCallback((e, it) => openMenu(e, linkEntries(it, filtering ? { onOpenFolder: () => onReveal(it) } : {}), it.name), [openMenu, filtering, onReveal]);
  // Copy link: the link goes on the clipboard and a Sonner toast says so, with the
  // domain under it. On phones the sheet closes first. The toast waits in `queued`
  // until Sonner has loaded and its Toaster is on the page.
  const [toaster, setToaster] = useState(null); // { toast, Toaster } once loaded
  const queued = useRef([]);
  const showToast = (t, item) => t('Link copied', { description: item.domain, icon: <CheckIcon16 />, duration: 2500 });
  const copy = useCallback(
    (item) => {
      copyLink(item);
      setSheet(null);
      if (toaster) {
        showToast(toaster.toast, item);
        return;
      }
      queued.current.push(item);
      loadToast()
        .then((m) => setToaster((cur) => cur || m))
        .catch(() => {
          queued.current = [];
        });
    },
    [toaster]
  );
  // The Toaster's own effects (its subscription) run before this one.
  useEffect(() => {
    if (!toaster || !queued.current.length) return;
    const items = queued.current;
    queued.current = [];
    items.forEach((it) => showToast(toaster.toast, it));
  }, [toaster]);

  // Filter change: the old grid fades out (120ms), then the new tiles rise in.
  // Moving between folders swaps at once.
  const [shownKey, setShownKey] = useState(viewKey);
  const frozen = useRef(null);
  const lastFolder = useRef(folderKey);
  useEffect(() => {
    if (viewKey === shownKey) return undefined;
    const sameFolder = lastFolder.current === folderKey;
    lastFolder.current = folderKey;
    if (!sameFolder || reducedMotion()) {
      setShownKey(viewKey);
      return undefined;
    }
    const t = setTimeout(() => setShownKey(viewKey), 120);
    return () => clearTimeout(t);
  }, [viewKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const leaving = shownKey !== viewKey && lastFolder.current === folderKey && frozen.current;
  useRise(regionRef, leaving ? `${shownKey}:leaving` : viewKey);
  useRowHeightCheck(gridRef, [shownKey]);

  const scopeName = current === tab ? 'Trove' : current.name;
  const alone = [
    ...filter.types.map((id) => ({ key: `type:${id}`, short: typeLabel(id), phrase: `${typeLabel(id)} pages`, count: scope.filter((it) => pageTypeOf(it) === id).length, only: () => setFilter((f) => ({ ...clearAll(f), types: [id], order: [`type:${id}`] })) })),
    ...filter.tags.map((slug) => ({ key: `tag:${slug}`, short: tagLabel(slug), phrase: `tagged ${tagLabel(slug)}`, count: scope.filter((it) => matches(it, { types: [], tags: [slug] })).length, only: () => setFilter((f) => ({ ...clearAll(f), tags: [slug], order: [`tag:${slug}`] })) })),
  ];

  const results = (
    <div ref={regionRef} key={viewKey} className="bm-results">
      {folders.length > 0 && (
        <div className="bm-folders">
          {folders.map((f) => (
            <FolderTile key={f.id} folder={f} onOpen={() => onOpenFolder([...folderIds, f.id])} />
          ))}
        </div>
      )}
      {items.length ? (
        <div className="bm-grid" ref={gridRef}>
          {items.map((it, k) => (
            <BookmarkTile
              key={it.key}
              item={it}
              index={k}
              where={filtering && it.folderNames.length ? `in ${it.folderNames.join(' / ')}` : null}
              onCopy={copy}
              onSheet={openSheet}
              onMenu={menuFor}
            />
          ))}
        </div>
      ) : filtering ? (
        <EmptyResult filter={filter} labelOf={tagLabel} scopeName={scopeName} alone={alone} on={on} />
      ) : (
        !folders.length && <p className="content__empty bm-empty-folder">This folder is empty.</p>
      )}
    </div>
  );
  if (!leaving) frozen.current = results;

  const sheetItem = sheet && sheet !== 'filters' ? sheet.item : null;

  return (
    <div className="bookmarks bm-view">
      <div className="bm-bar">
        <nav className="bm-crumbs" aria-label="Folder path">
          {parts.map((part, k) => {
            const last = k === parts.length - 1;
            return (
              <Fragment key={part.id || 'root'}>
                {k > 0 && (
                  <span className="bm-crumbs__sep" aria-hidden="true">
                    /
                  </span>
                )}
                <button type="button" className={`bm-crumbs__part${last ? ' is-current' : ''}`} aria-current={last ? 'page' : undefined} onClick={() => onOpenFolder(folderIds.slice(0, k))} title={part.name}>
                  {part.name}
                </button>
              </Fragment>
            );
          })}
        </nav>
        <div className="bm-tools">
          <span className="bm-count num" aria-live="polite">
            {countText}
          </span>
          <span className="bm-desk">
            <RandomButton disabled={!pool.length} tip={randomTip} onPick={onRandom} />
          </span>
          <span className="bm-desk">
            <FiltersButton count={n} expanded={panel} onClick={openFilters} />
          </span>
          <span className="bm-desk">
            <SortMenu sort={filter.sort} onSort={on.sort} />
          </span>
        </div>
      </div>

      <div className="bm-pills bm-types bm-desk" role="group" aria-label="Page type">
        <TypePills filter={filter} onToggleType={on.toggleType} onAll={on.allTypes} counts={typeCountsNow} showCounts={false} />
      </div>
      <div className="bm-ptools">
        <FiltersButton count={n} expanded={sheet === 'filters'} onClick={() => setSheet('filters')} />
        <RandomButton compact disabled={!pool.length} tip={randomTip} onPick={onRandom} />
        <PhoneTypeRow filter={filter} onToggleType={on.toggleType} onAll={on.allTypes} counts={typeCountsNow} />
      </div>

      {panel && (
        <FiltersPanel
          filter={filter}
          tags={tagsInScope}
          folders={folderList}
          currentIds={folderIds}
          rootCount={countItems(tab)}
          matchCount={filtering ? items.length : scope.length}
          on={on}
          onClose={() => setPanel(false)}
        />
      )}
      <ActiveTags filter={filter} labelOf={tagLabel} on={on} />

      <div className={`bm-swap${leaving ? ' is-leaving' : ''}`}>{leaving ? frozen.current : results}</div>

      <BottomSheet
        open={sheet === 'filters'}
        onClose={() => setSheet(null)}
        label="Filters"
        title="Filters"
        className="bsheet--filters"
        footer={
          <>
            <button type="button" className="bm-button bm-button--light" onClick={on.clear}>
              Clear all
            </button>
            <button type="button" className="bm-button bm-button--dark" onClick={() => setSheet(null)}>
              Show {filtering ? items.length : scope.length} bookmark{(filtering ? items.length : scope.length) === 1 ? '' : 's'}
            </button>
          </>
        }
      >
        <FiltersSheetBody filter={filter} tags={tagsInScope} typeCounts={typeCountsNow} folders={folderList} currentIds={folderIds} rootCount={countItems(tab)} on={on} />
      </BottomSheet>
      <BottomSheet open={Boolean(sheetItem)} onClose={() => setSheet(null)} label={sheetItem ? sheetItem.name : 'Bookmark'} className="bsheet--actions">
        {sheetItem && <ActionSheetBody item={sheetItem} onCopy={() => copy(sheetItem)} onClose={() => setSheet(null)} />}
      </BottomSheet>
      {toaster && <toaster.Toaster position={phone ? 'bottom-center' : 'bottom-right'} offset={24} mobileOffset={{ bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))' }} />}
      {menuEl}
    </div>
  );
}
