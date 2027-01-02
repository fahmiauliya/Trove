import { useLayoutEffect, useRef, useState } from 'react';
import TroveOrb from './TroveOrb.jsx';
import { V2ChevronLeft, V2SearchIcon } from './V2Icons.jsx';
import Tabs from './Tabs.jsx';
import { useSearch } from './Search.jsx';
import { modLabel, useDesktop } from '../lib/platform.js';
import { PAGE_TYPES } from '../lib/bookmarkFilters.js';

// The top row of every page (Figma "Nav/Desktop top bar"): the Trove mark on the
// left, the main tabs and search in the middle, Donate + Submit on the right. On
// desktop (1024px and up) it stays at the top while the page scrolls and the tabs
// live here; below that the tabs float at the bottom (BottomBar) and the middle shows
// `children` instead (the page types on Bookmarks), which on phones drop to their own
// row under it.
// Every page that is not one of the four tabs (a bookmark, What's new and one of its
// entries, a missing page) passes `back`: { href, onClick, label }. At every width the
// top bar then shows a Back button in place of the mark, and the page draws no Back of
// its own. On desktop such a page also has nothing in the middle (no tabs, no search
// button; ⌘K / Ctrl K still opens search): just Back, Donate and Submit. The tabs pass
// no `back` and keep the mark, the tabs and search. A plain click on Back runs
// onClick; cmd/ctrl-click opens href as usual.
function BackButton({ back, className = '' }) {
  return (
    <a
      className={`v2-btn v2-btn--glass${className ? ` ${className}` : ''}${back.className ? ` ${back.className}` : ''}`}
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
  );
}

export default function TopBar({ onLogo, onDonate, onSubmit, activeTab = null, onSelectTab, back = null, className = '', children = null }) {
  const [hover, setHover] = useState(false);
  const search = useSearch();
  const shortcut = modLabel('K');
  const desktop = useDesktop();
  // The tabs and search sit in the middle on desktop, but only on the tab pages.
  const nav = Boolean(onSelectTab && desktop && !back);
  return (
    <div className={`topbar container--v2${children ? ' has-center' : ''}${back ? ' has-back' : ''}${className ? ` ${className}` : ''}`}>
      {desktop && (
        <div className="topbar__blur" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      <div className="topbar__left">
        {back && <BackButton back={back} className="topbar__back" />}
        <button
          type="button"
          className="v2-iconbtn topbar__logo"
          onClick={onLogo || (() => onSelectTab?.('bookmarks'))}
          onPointerEnter={() => setHover(true)}
          onPointerLeave={() => setHover(false)}
          aria-label="Trove, go to the first tab"
          title="Trove"
        >
          <TroveOrb size={18} state={hover ? 'hover' : 'idle'} tone="dark" />
        </button>
      </div>
      {(children || nav) && (
      <div className="topbar__center">
        {children && <div className="topbar__types">{children}</div>}
        {nav && (
          <div className="topbar__nav">
            <span className="topbar__spacer" aria-hidden="true" />
            <Tabs activeTab={activeTab} onSelectTab={onSelectTab} />
            <button type="button" className="v2-iconbtn topbar__search" onClick={search?.openSearch} aria-label={`Search (${shortcut})`} title={`Search  ${shortcut}`}>
              <V2SearchIcon />
            </button>
          </div>
        )}
      </div>
      )}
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
