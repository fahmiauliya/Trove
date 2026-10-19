import { Fragment, useEffect, useRef } from 'react';
import Card from './Card.jsx';
import FolderCard from './FolderCard.jsx';
import { preloadItems } from './PreviewImage.jsx';
import { CloseIcon } from './Icons.jsx';
import { countItems, folderBookmarks, folderChildren, folderCountLabel, folderPath, isFolder, itemForNode, tagSlug, walkBookmarks } from '../lib/references.js';
import { useRowHeightCheck } from '../lib/layoutChecks.js';
import { linkEntries, useCardMenu } from './CardMenu.jsx';

// The Bookmarks tab. A breadcrumb (Bookmarks / Galleries / Awards, every part
// clickable) sits above one grid with the current folder's subfolders first and
// its bookmarks after them. Moving between folders swaps the content at once.
//
// With a tag selected, every bookmark in the tab that carries it is listed in
// one flat grid, in folder order (a folder's own bookmarks, then its
// subfolders, recursively); the header reads "Bookmarks / #Tag ✕" with the
// count, each card says where it lives, and a right-click offers Open folder,
// Open site and Copy link.
function taggedInOrder(root, tag) {
  const out = [];
  const visit = (folder) => {
    for (const n of folder.children || []) if (!isFolder(n)) out.push(itemForNode(n));
    for (const n of folder.children || []) if (isFolder(n)) visit(n);
  };
  visit(root);
  return out.filter((it) => it && (it.tags || []).some((t) => tagSlug(t) === tag));
}

export default function BookmarksView({ tab, folderIds, tag, tagLabel, onOpenFolder, onClearTag, onReveal }) {
  const gridRef = useRef(null);
  const { openMenu, element: menuEl } = useCardMenu();
  const path = folderPath(tab, folderIds);
  const current = path.length ? path[path.length - 1] : tab;
  const folders = folderChildren(current);
  const bookmarks = folderBookmarks(current).map(itemForNode);
  const tagged = tag ? taggedInOrder(tab, tag) : null;
  const count = current === tab ? `${countItems(tab)} bookmarks` : folderCountLabel(current);
  const parts = [{ id: null, name: tab.label }, ...path];

  // Warm the top-level folders' screenshots when the browser is idle.
  useEffect(() => {
    const items = folderChildren(tab).flatMap((f) => [...walkBookmarks(f.children)].map(({ node }) => itemForNode(node))).filter(Boolean);
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 800));
    const id = idle(() => preloadItems(items));
    return () => (window.cancelIdleCallback || clearTimeout)(id);
  }, [tab]);
  useRowHeightCheck(gridRef, [folderIds, tag]);

  const menuFor = (it) => (e) => openMenu(e, linkEntries(it, { onOpenFolder: () => onReveal(it) }), it.name);

  return (
    <div className="bookmarks">
      <nav className="crumbs" aria-label="Folder path">
        <div className="crumbs__path">
          {tag ? (
            <>
              <button type="button" className="crumbs__part" onClick={onClearTag}>{tab.label}</button>
              <span className="crumbs__sep" aria-hidden="true">/</span>
              <span className="crumbs__part is-current crumbs__tag">
                #{tagLabel}
                <button type="button" className="crumbs__clear" onClick={onClearTag} aria-label="Clear tag filter" title="Clear filter (Esc)">
                  <CloseIcon width={12} height={12} />
                </button>
              </span>
            </>
          ) : (
            parts.map((part, k) => {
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
            })
          )}
        </div>
        <span className="crumbs__count num">{tag ? `${tagged.length} bookmark${tagged.length === 1 ? '' : 's'}` : count}</span>
      </nav>

      {tag ? (
        tagged.length ? (
          <div className="card-grid" ref={gridRef}>
            {tagged.map((it, k) => (
              <Card key={it.key} item={it} priority={k < 8} meta={`in ${it.folderNames.length ? it.folderNames.join(' / ') : tab.label}`} onMenu={menuFor(it)} />
            ))}
          </div>
        ) : (
          <p className="content__empty">No bookmarks tagged “{tagLabel}”.</p>
        )
      ) : folders.length + bookmarks.length ? (
        <div className={`card-grid${folders.length ? ' has-folders' : ''}`} ref={gridRef}>
          {folders.map((f) => (
            <FolderCard key={f.id} folder={f} onOpen={() => onOpenFolder([...folderIds, f.id])} />
          ))}
          {bookmarks.map((it, k) => (
            <Card key={it.key} item={it} priority={k < 8} onMenu={menuFor(it)} />
          ))}
        </div>
      ) : (
        <p className="content__empty">This folder is empty.</p>
      )}
      {menuEl}
    </div>
  );
}
