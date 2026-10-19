import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import Card from './Card.jsx';
import FolderCard from './FolderCard.jsx';
import { preloadItems } from './PreviewImage.jsx';
import { countItems, folderBookmarks, folderChildren, folderCountLabel, folderPath, itemForNode, tagSlug, walkBookmarks } from '../lib/references.js';
import { useRowHeightCheck } from '../lib/layoutChecks.js';

// The Bookmarks tab. A breadcrumb (Bookmarks / Galleries / Awards, every part
// clickable) sits above one grid with the current folder's subfolders first and
// its bookmarks after them. While a tag filter is on, every bookmark under the
// current folder that carries the tag is listed instead.
//
// Moving between folders never remounts the page: the grid's wrapper locks its
// height both ways, the old cards fade out (120ms), the new ones fade in staggered
// (180ms), and the wrapper eases to the new height (250ms) so the footer
// glides. With the View Transitions API the browser cross-fades the grid; with
// reduced motion the swap is instant and only the height is eased.
const OUT_MS = 120;
const sameIds = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function BookmarksView({ tab, folderIds, tag, tagLabel, onOpenFolder }) {
  // What the grid currently shows (lags the route while the swap animates).
  const [shown, setShown] = useState({ folderIds, tag, gen: 0 });
  const [leaving, setLeaving] = useState(false);
  const wrapRef = useRef(null);
  const gridRef = useRef(null);
  const timers = useRef([]);

  useEffect(() => {
    if (sameIds(shown.folderIds, folderIds) && shown.tag === tag) return undefined;
    const wrap = wrapRef.current;
    const clear = () => timers.current.forEach(clearTimeout);
    clear();
    // 1. Lock the current height (both ways) so nothing below moves during the swap.
    if (wrap) {
      wrap.style.transition = 'none';
      wrap.style.height = `${wrap.offsetHeight}px`;
      wrap.style.overflow = 'hidden';
    }
    const swap = () => setShown((s) => ({ folderIds, tag, gen: s.gen + 1 }));
    // 3. After the new content is in, ease the wrapper to its height, then let go.
    const settle = () => {
      if (!wrap || !gridRef.current) return;
      const target = gridRef.current.offsetHeight;
      requestAnimationFrame(() => {
        const release = () => {
          wrap.style.height = '';
          wrap.style.overflow = '';
          wrap.style.transition = '';
          wrap.removeEventListener('transitionend', release);
        };
        if (reducedMotion()) {
          release();
          return;
        }
        wrap.style.transition = 'height 250ms ease';
        wrap.style.height = `${target}px`;
        wrap.addEventListener('transitionend', release);
        timers.current.push(setTimeout(release, 320));
      });
    };
    if (reducedMotion()) {
      swap();
      timers.current.push(setTimeout(settle, 0));
      return clear;
    }
    if (typeof document.startViewTransition === 'function') {
      const vt = document.startViewTransition(() => flushSync(swap));
      vt.updateCallbackDone.then(settle, settle);
      return clear;
    }
    // 2. Fallback: fade the old grid out, swap, fade the new one in (staggered via CSS).
    setLeaving(true);
    timers.current.push(
      setTimeout(() => {
        setLeaving(false);
        swap();
        timers.current.push(setTimeout(settle, 0));
      }, OUT_MS)
    );
    return clear;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folderIds, tag]);

  const path = folderPath(tab, folderIds);
  const current = path.length ? path[path.length - 1] : tab;
  const shownPath = folderPath(tab, shown.folderIds);
  const shownFolder = shownPath.length ? shownPath[shownPath.length - 1] : tab;
  const folders = folderChildren(shownFolder);
  const bookmarks = folderBookmarks(shownFolder).map(itemForNode);
  const tagged = useMemo(
    () => (shown.tag ? [...walkBookmarks(shownFolder.children)].map(({ node }) => itemForNode(node)).filter((it) => (it.tags || []).some((t) => tagSlug(t) === shown.tag)) : null),
    [shownFolder, shown.tag]
  );
  const count = current === tab ? `${countItems(tab)} bookmarks` : folderCountLabel(current);
  const parts = [{ id: null, name: tab.label }, ...path];

  // Warm the top-level folders' screenshots when the browser is idle.
  useEffect(() => {
    const items = folderChildren(tab).flatMap((f) => [...walkBookmarks(f.children)].map(({ node }) => itemForNode(node))).filter(Boolean);
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 800));
    const id = idle(() => preloadItems(items));
    return () => (window.cancelIdleCallback || clearTimeout)(id);
  }, [tab]);

  useRowHeightCheck(gridRef, [shown.gen]);
  useLayoutEffect(() => {
    if (gridRef.current) gridRef.current.style.setProperty('--cards', String(gridRef.current.children.length));
  }, [shown.gen]);

  let i = 0;
  const idx = () => ({ '--i': i++ });

  return (
    <div className="bookmarks">
      <nav className="crumbs" aria-label="Folder path">
        <div className="crumbs__path">
          {parts.map((part, k) => {
            const last = k === parts.length - 1;
            return (
              <Fragment key={part.id || 'root'}>
                {k > 0 && (
                  <span className="crumbs__sep" aria-hidden="true">
                    /
                  </span>
                )}
                <button type="button" className={`crumbs__part${last ? ' is-current' : ''}`} aria-current={last ? 'page' : undefined} onClick={() => onOpenFolder(folderIds.slice(0, k))}>
                  {part.name}
                </button>
              </Fragment>
            );
          })}
        </div>
        <span className="crumbs__count num">{tag ? `${(tagged || []).length} tagged` : count}</span>
      </nav>

      <div className="bgrid-wrap" ref={wrapRef}>
        {shown.tag ? (
          tagged.length ? (
            <div key={shown.gen} className={`card-grid bgrid${leaving ? ' is-leaving' : ''}`} ref={gridRef}>
              {tagged.map((it, k) => (
                <Card key={it.key} item={it} priority={k < 8} reserveDescription={false} style={idx()} />
              ))}
            </div>
          ) : (
            <p className="content__empty">
              No bookmarks tagged “{tagLabel}” in {shownFolder.name || tab.label}.
            </p>
          )
        ) : folders.length + bookmarks.length ? (
          <div key={shown.gen} className={`card-grid bgrid${leaving ? ' is-leaving' : ''}`} ref={gridRef}>
            {folders.map((f) => (
              <span key={f.id} className="bgrid__cell" style={idx()}>
                <FolderCard folder={f} onOpen={() => onOpenFolder([...shown.folderIds, f.id])} />
              </span>
            ))}
            {bookmarks.map((it, k) => (
              <span key={it.key} className="bgrid__cell" style={idx()}>
                <Card item={it} priority={k < 8} reserveDescription={false} />
              </span>
            ))}
          </div>
        ) : (
          <p className="content__empty">This folder is empty.</p>
        )}
      </div>
    </div>
  );
}
