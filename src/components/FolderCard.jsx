import { useRef } from 'react';
import PreviewImage, { preloadItems } from './PreviewImage.jsx';
import { folderCountLabel, folderPreviews, itemForNode, walkBookmarks } from '../lib/references.js';

// A folder tile for the Bookmarks tab, rebuilt from the Figma layers
// (Portfolio 2026, node 559:21238). Inside a gray tile sits a Finder-style
// folder 75% of the tile's width: a gradient back panel with a slanted tab
// (two slots on it), a white paper sheet carrying a ghosted thumbnail of the
// first bookmark, and a translucent blurred front panel cut to the folder's
// front shape, with a hexagon badge (the folder's initial), the name and the
// count at the bottom left. Every length is in container units of the
// folder's width, so the proportions hold at any grid width.
const FRONT_MASK = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 253.5 174.217' preserveAspectRatio='none'><path d='M0 0H73.26L74.16 .045 75.05 .18 75.92 .405 76.77 .713 77.58 1.11 78.35 1.583 104.167 19.324 104.94 19.797 105.75 20.194 106.6 20.502 107.47 20.727 108.36 20.862 109.26 20.907H243L245.715 21.267 248.25 22.317 250.425 23.982 252.09 26.157 253.14 28.692 253.5 31.407V174.217H0Z' fill='black'/></svg>\")";

export default function FolderCard({ folder, onOpen }) {
  const preview = folderPreviews(folder, 1).map(itemForNode).filter(Boolean)[0];
  const count = folderCountLabel(folder);
  const initial = (folder.name || '?').trim().charAt(0).toUpperCase();
  // Hovering 120ms (or focusing) warms the folder's screenshots so opening it never pops.
  const timer = useRef(null);
  const warm = () => preloadItems([...walkBookmarks(folder.children)].map(({ node }) => itemForNode(node)).filter(Boolean));
  const onEnter = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(warm, 120);
  };
  const onLeave = () => clearTimeout(timer.current);

  return (
    <button type="button" className="folder" onClick={onOpen} onPointerEnter={onEnter} onPointerLeave={onLeave} onFocus={warm} aria-label={`${folder.name} folder, ${count}`}>
      <span className="folder__body">
        <span className="folder__shadow" aria-hidden="true" />
        {/* Back panel + tab as one shape (253.5 × 233.22 design units). */}
        <svg className="folder__back" viewBox="0 0 253.5 233.22" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={`folder-back-${folder.id}`} gradientUnits="userSpaceOnUse" x1="0" y1="23.32" x2="0" y2="211.07">
              <stop offset="0" stopColor="#c6c6c6" />
              <stop offset="0.05" stopColor="#c6c6c6" />
              <stop offset="0.14" stopColor="#a0a0a0" />
              <stop offset="1" stopColor="#979797" />
            </linearGradient>
          </defs>
          <path d="M0 33.82A10.5 10.5 0 0 1 10.5 23.32H149L163 11.7Q165.8 9.43 169 9.43H243A10.5 10.5 0 0 1 253.5 19.93V200.57A10.5 10.5 0 0 1 243 211.07H10.5A10.5 10.5 0 0 1 0 200.57Z" fill={`url(#folder-back-${folder.id})`} />
          <rect x="199.74" y="14.97" width="27.74" height="3.69" rx="1.5" fill="#a3a3a3" />
          <rect x="234.17" y="14.97" width="13.39" height="3.69" rx="1.5" fill="#a3a3a3" />
        </svg>
        <span className="folder__paper" aria-hidden="true">
          {preview && (
            <span className="folder__ghost">
              <PreviewImage item={preview} className="folder__shot" iconSize={12} />
            </span>
          )}
        </span>
        <span className="folder__front" style={{ WebkitMaskImage: FRONT_MASK, maskImage: FRONT_MASK }}>
          <span className="folder__meta">
            <span className="folder__badge" aria-hidden="true">
              <svg viewBox="0 0 22.329 25.388">
                <path d="M11.164 1.249 21.08 6.971v11.446l-9.916 5.722-9.916-5.722V6.971z" fill="#fff" stroke="#fff" strokeWidth="2.497" strokeLinejoin="round" />
              </svg>
              <span className="folder__initial">{initial}</span>
            </span>
            <span className="folder__text">
              <span className="folder__name">{folder.name}</span>
              <span className="folder__count">{count}</span>
            </span>
          </span>
        </span>
      </span>
    </button>
  );
}
