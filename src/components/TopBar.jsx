import { useLayoutEffect, useRef, useState } from 'react';
import TroveOrb from './TroveOrb.jsx';
import { V2ChevronLeft } from './V2Icons.jsx';
import { PAGE_TYPES } from '../lib/bookmarkFilters.js';

// The top row of the v2 tab pages (Figma "Nav/Desktop categories"): the Trove mark on
// the left, the page types in the middle (Bookmarks only) and Donate + Submit on the
// right. It sits in the page and scrolls away; the tabs live in the bottom bar.
// On phones the page types drop to their own row under it, scrolling sideways.
// Pages under a tab (a bookmark, What's new, a missing page) pass `back` instead:
// { href, onClick, label } shows a Back button (Figma "Bookmark page v2" header) in
// place of the mark. A plain click runs onClick; cmd/ctrl-click opens href as usual.
export default function TopBar({ onLogo, onDonate, onSubmit, back = null, className = '', children = null }) {
  const [hover, setHover] = useState(false);
  return (
    <div className={`topbar container--v2${children ? ' has-center' : ''}${className ? ` ${className}` : ''}`}>
      <div className="topbar__left">
        {back ? (
          <a
            className={`v2-btn v2-btn--glass topbar__back${back.className ? ` ${back.className}` : ''}`}
            href={back.href}
            onClick={(e) => {
              if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !back.onClick) return;
              e.preventDefault();
              back.onClick(e);
            }}
          >
            <V2ChevronLeft />
            {back.label || 'Back'}
          </a>
        ) : (
        <button
          type="button"
          className="v2-iconbtn topbar__logo"
          onClick={onLogo}
          onPointerEnter={() => setHover(true)}
          onPointerLeave={() => setHover(false)}
          aria-label="Trove, go to the first tab"
          title="Trove"
        >
          <TroveOrb size={20} state={hover ? 'hover' : 'idle'} tone="dark" />
        </button>
        )}
      </div>
      {children && <div className="topbar__center">{children}</div>}
      <div className="topbar__right">
        <button type="button" className="v2-btn v2-btn--glass" onClick={onDonate} aria-haspopup="dialog">
          Donate
        </button>
        <button type="button" className="v2-btn v2-btn--dark" onClick={onSubmit} aria-haspopup="dialog">
          Submit
        </button>
      </div>
    </div>
  );
}

// The page types the row always offers (the Figma row); others show once they have
// bookmarks, and a chosen one always shows so it can be turned off.
const CORE_TYPES = new Set(['landing', 'portfolio', 'blog', 'ecommerce', 'about', 'career', 'sign-up']);

// The page-type switch (Figma "Page type"): All plus the types, in a grey track with
// the chosen one raised. One type at a time: a click picks it, a click on the chosen
// one (or All) shows all again.
export function PageTypeTabs({ filter, counts, onPick, onAll }) {
  const ref = useRef(null);
  const types = PAGE_TYPES.filter(([id]) => CORE_TYPES.has(id) || counts?.[id] > 0 || filter.types.includes(id));
  // Keep the chosen type in view when the row scrolls (phones).
  useLayoutEffect(() => {
    const el = ref.current;
    const sel = el?.querySelector('[aria-pressed="true"]');
    if (!el || !sel || el.scrollWidth <= el.clientWidth + 1) return;
    const left = sel.offsetLeft - (el.clientWidth - sel.offsetWidth) / 2;
    el.scrollLeft = Math.max(0, left);
  }, [filter.types.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="ptypes" ref={ref}>
      <div className="ptypes__track" role="group" aria-label="Page type">
        <button type="button" className="ptab" aria-pressed={!filter.types.length} onClick={onAll}>
          All
        </button>
        {types.map(([id, label]) => (
          <button key={id} type="button" className={`ptab${counts && !counts[id] ? ' is-zero' : ''}`} aria-pressed={filter.types.includes(id)} onClick={() => onPick(id)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
