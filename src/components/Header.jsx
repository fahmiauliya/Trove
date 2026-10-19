import { useState } from 'react';
import { SearchIcon } from './Icons.jsx';
import { modLabel } from '../lib/platform.js';
import { SearchField, SearchPanel, useSearch } from './Search.jsx';
import TroveOrb from './TroveOrb.jsx';

// Fixed dark pill (Figma 559:21425): the orb logo on the left and the search
// button with its ⌘K hint on the right. The pill never changes size or
// position: while search is open only its content cross-fades, "Trove" and
// the search icon out, the field and its ✕ in, at the same places, and the
// results extend the pill downward as one surface (SearchPanel inside it).
export default function Header({ onLogo }) {
  const search = useSearch();
  const open = Boolean(search?.open);
  const mounted = search ? search.phase !== 'closed' : false;
  const [hover, setHover] = useState(false);
  const orbState = open ? 'thinking' : hover ? 'hover' : 'idle';
  return (
    <header className={`header chrome-pill${open ? ' is-search' : ''}`}>
      <div className="header__inner">
        <button type="button" className="logo" onClick={onLogo} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} aria-label="Trove, go to the first tab">
          <TroveOrb size={22} state={orbState} className="logo__orb" />
          <span className={`logo__text${open ? ' is-faded' : ''}`}>Trove</span>
        </button>
        <button type="button" className={`search-button${open ? ' is-faded' : ''}`} onClick={search?.openSearch} aria-label={`Search (${modLabel('K')})`} tabIndex={open ? -1 : 0} aria-hidden={open || undefined}>
          <SearchIcon />
          <span className="search-button__hint hide-on-touch" aria-hidden="true">{modLabel('K')}</span>
        </button>
        {mounted && <SearchField />}
      </div>
      {mounted && <SearchPanel />}
    </header>
  );
}
