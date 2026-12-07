import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BookmarkTile, { copyLink, downloadImage, placeActs, topImageSrc } from './BookmarkTile.jsx';
import BottomSheet from './BottomSheet.jsx';
import { FolderArt } from './FolderCard.jsx';
import { preloadItems } from './PreviewImage.jsx';
import { ActiveTags, EmptyResult, FiltersButton, FiltersPanel, FiltersSheetBody, PhoneTypeRow, SortMenu, TypePills } from './BookmarkFilters.jsx';
import { CheckIcon16, DownloadIcon, LinkIcon, OpenIcon, SaveIcon, SavedIcon } from './BookmarkIcons.jsx';
import { linkEntries, useCardMenu } from './CardMenu.jsx';
import { countItems, isNew, folderBookmarks, folderChildren, folderCountLabel, folderPath, isFolder, itemForNode, tagLabel, tagSlug as slugOf, walkBookmarks } from '../lib/references.js';
import { activeCount, bookmarksUnder, clearAll, clearTypes, indexOrder, isFiltering, matches, pageTypeOf, setSaved, sortItems, tagCounts, toggle, typeCounts, typeLabel } from '../lib/bookmarkFilters.js';
import { FLAGS } from '../lib/flags.js';
import { toggleSaved, useSaved } from '../lib/saved.js';
import { useRowHeightCheck } from '../lib/layoutChecks.js';

// The Bookmarks tab (v2).
//
// Row 1: the breadcrumb (Bookmarks / Galleries / Awards, every part clickable) on
// the left; the count, Filters and Sort on the right. Row 2: All plus 13 page-type
// pills (several can be on). With tags on, a row of black chips and Clear all.
// Filters opens an inline panel on desktop and tablet and a bottom sheet on phones.
//
// Without filters the current folder shows its subfolders as compact tiles, then its
// own bookmarks. With any filter on, every bookmark in the folder at any depth that
// matches is listed in one grid and each tile says which folder it is in. Filters
// live in the URL (?type=…&tags=…&sort=oldest&saved=1), the folder in the hash.

const phoneQuery = '(max-width: 640px)';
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

// Phones: the ⋯ sheet for one bookmark: the site, its type and address, its tags
// (tap to filter) and the actions.
function ActionSheetBody({ item, filter, onToggleTag, onCopy, onClose }) {
  const saved = useSaved();
  const isSaved = saved.has(item.key);
  return (
    <>
      <div className="bm-sheet-site">
        <img src={topImageSrc(item)} alt="" width={64} height={40} />
        <div>
          <strong>{item.name}</strong>
          <span>
            {typeLabel(pageTypeOf(item))}, {item.domain}
          </span>
        </div>
      </div>
      {(item.tags || []).length > 0 && (
        <div className="bm-sheet-tags" role="group" aria-label="Tags, tap to filter">
          {item.tags.map((t) => (
            <button
              key={t}
              type="button"
              className="bm-pill"
              aria-pressed={filter.tags.includes(slugOf(t))}
              onClick={() => {
                onToggleTag(slugOf(t));
                onClose();
              }}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      <div className="bm-alist" role="menu" aria-label={`Actions for ${item.name}`}>
        {FLAGS.save && (
          <button type="button" className="bm-menu__item" role="menuitem" onClick={() => toggleSaved(item.key)} data-autofocus>
            {isSaved ? <SavedIcon /> : <SaveIcon />}
            {isSaved ? 'Saved' : 'Save'}
          </button>
        )}
        <button type="button" className="bm-menu__item" role="menuitem" onClick={onCopy} data-autofocus={FLAGS.save ? undefined : true}>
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
  const savedSet = useSaved();
  const [panel, setPanel] = useState(false);
  const [sheet, setSheet] = useState(null); // null | 'filters' | { item }
  const [toast, setToast] = useState(false);
  const toastTimer = useRef(null);

  useMemo(() => indexOrder(tab.children), [tab]);
  const path = folderPath(tab, folderIds);
  const current = path.length ? path[path.length - 1] : tab;
  const parts = [{ id: null, name: tab.label }, ...path];
  const filtering = isFiltering(filter);
  const scope = useMemo(() => bookmarksUnder(current), [current]);
  const folders = filtering ? [] : folderChildren(current);
  const items = filtering
    ? sortItems(scope.filter((it) => matches(it, filter, savedSet)), filter.sort)
    : sortItems(folderBookmarks(current).map(itemForNode).filter(Boolean), filter.sort);
  // "New": added in the last 7 days, and never on every tile at once.
  const fresh = new Set(items.filter((it) => isNew(it.added, Date.now(), 7)).map((it) => it.key));
  if (fresh.size === items.length) fresh.clear();
  const total = current === tab ? countItems(tab) : scope.length;
  const countText = filtering ? `${items.length} of ${total} bookmark${total === 1 ? '' : 's'}` : current === tab ? `${total} bookmarks` : folderCountLabel(current);
  const tagsInScope = useMemo(() => tagCounts(scope), [scope]);
  const typeCountsNow = typeCounts(scope, filter, savedSet);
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
      if (mq.matches) setPanel(false);
      else setSheet((s) => (s === 'filters' ? null : s));
    };
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const viewKey = JSON.stringify([folderIds, filter.types, filter.tags, filter.sort, filter.saved]);
  const folderKey = folderIds.join('/');

  const on = useMemo(
    () => ({
      toggleType: (id) => setFilter((f) => toggle(f, 'type', id)),
      allTypes: () => setFilter((f) => clearTypes(f)),
      toggleTag: (slug) => setFilter((f) => toggle(f, 'tag', slug)),
      clear: () => setFilter((f) => clearAll(f)),
      sort: (s) => setFilter((f) => ({ ...f, sort: s })),
      saved: (v) => setFilter((f) => setSaved(f, v)),
      openFolder: (ids) => onOpenFolder(ids),
    }),
    [setFilter, onOpenFolder]
  );

  const openFilters = () => {
    if (isPhone()) setSheet('filters');
    else setPanel((p) => !p);
  };
  const openSheet = useCallback((item) => setSheet({ item }), []);
  const menuFor = useCallback((e, it) => openMenu(e, linkEntries(it, filtering ? { onOpenFolder: () => onReveal(it) } : {}), it.name), [openMenu, filtering, onReveal]);
  const moreTags = useCallback(
    (e, rest) => {
      const r = e.currentTarget.getBoundingClientRect();
      openMenu({ clientX: r.left, clientY: r.bottom + 4, preventDefault() {}, stopPropagation() {} }, rest.map((t) => ({ label: t, onSelect: () => on.toggleTag(slugOf(t)) })), 'More tags');
    },
    [openMenu, on]
  );
  const phoneCopy = (item) => {
    copyLink(item);
    setSheet(null);
    setToast(true);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(false), 2500);
  };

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
    ...(filter.saved ? [{ key: 'saved', short: 'saved', phrase: 'saved', count: scope.filter((it) => savedSet.has(it.key)).length, only: () => setFilter((f) => setSaved(clearAll(f), true)) }] : []),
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
              fresh={fresh.has(it.key)}
              where={filtering && it.folderNames.length ? `in ${it.folderNames.join(' / ')}` : null}
              activeTags={filter.tags}
              onToggleTag={on.toggleTag}
              onMoreTags={moreTags}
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
        <PhoneTypeRow filter={filter} onToggleType={on.toggleType} onAll={on.allTypes} />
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
        {sheetItem && <ActionSheetBody item={sheetItem} filter={filter} onToggleTag={on.toggleTag} onCopy={() => phoneCopy(sheetItem)} onClose={() => setSheet(null)} />}
      </BottomSheet>
      {toast && (
        <div className="bm-toast glass" role="status">
          <CheckIcon16 />
          Link copied
        </div>
      )}
      {menuEl}
    </div>
  );
}
