import { useRef } from 'react';
import PreviewImage, { preloadItems } from './PreviewImage.jsx';
import { FolderIcon } from './Icons.jsx';
import { folderCountLabel, folderPreviews, itemForNode, walkBookmarks } from '../lib/references.js';

// The folder illustration that fills a 16:10 box: a gradient back panel with a
// tab on its top left, up to three white sheets showing the first screenshots
// inside the folder (fanned, peeking out above the flap), and a frosted front
// flap over the lower part. An empty folder shows one blank sheet. No text.
export function FolderArt({ folder, className = '' }) {
  const previews = folderPreviews(folder, 3).map(itemForNode).filter(Boolean);
  return (
    <span className={`fold ${className}`.trim()} aria-hidden="true">
      <svg className="fold__back" viewBox="0 0 160 100" preserveAspectRatio="none">
        <defs>
          <linearGradient id={`fold-${folder.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#E6E6E6" />
            <stop offset="1" stopColor="#DCDCDC" />
          </linearGradient>
        </defs>
        <path d="M6 0H48Q54 0 58 3L66 8Q70 10 76 10H154A6 6 0 0 1 160 16V90A10 10 0 0 1 150 100H10A10 10 0 0 1 0 90V6A6 6 0 0 1 6 0Z" fill={`url(#fold-${folder.id})`} />
      </svg>
      <span className="fold__papers">
        {previews.length ? (
          previews.map((item, i) => (
            <span key={item.key} className={`fold__paper fold__paper--${i}`}>
              <PreviewImage item={item} className="fold__shot" iconSize={14} />
            </span>
          ))
        ) : (
          <span className="fold__paper fold__paper--1 fold__paper--blank" />
        )}
      </span>
      <span className="fold__flap" />
    </span>
  );
}

// A folder as a tile with the same parts as a link card: a chip row ("Folder"
// and the count), the 16:10 area with the illustration, then the name and
// "Folder · 6 bookmarks" in the same reserved text rows. Hover only moves the
// sheets inside the illustration; the box never changes.
export default function FolderCard({ folder, onOpen }) {
  const count = folderCountLabel(folder);
  // Hovering 120ms (or focusing) warms the folder's screenshots so opening it never pops.
  const timer = useRef(null);
  const warm = () => preloadItems([...walkBookmarks(folder.children)].map(({ node }) => itemForNode(node)).filter(Boolean));
  const onEnter = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(warm, 120);
  };
  const onLeave = () => clearTimeout(timer.current);

  return (
    <button type="button" className="card card--folder" onClick={onOpen} onPointerEnter={onEnter} onPointerLeave={onLeave} onFocus={warm} aria-label={`${folder.name} folder, ${count}`}>
      <span className="card__tags">
        <span className="card__tag card__tag--folder">
          <FolderIcon width={12} height={12} />
          Folder
        </span>
        <span className="card__tag">{count}</span>
      </span>
      <span className="card__frame card__frame--folder">
        <FolderArt folder={folder} />
      </span>
      <span className="card__text">
        <span className="card__name">{folder.name}</span>
        <span className="card__desc">Folder · {count}</span>
      </span>
    </button>
  );
}
