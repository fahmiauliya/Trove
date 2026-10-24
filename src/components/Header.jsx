import { useState } from 'react';
import { SearchIcon } from './Icons.jsx';
import { modLabel } from '../lib/platform.js';
import { SearchField, SearchPanel, useSearch } from './Search.jsx';
import TroveOrb from './TroveOrb.jsx';
import Tabs from './Tabs.jsx';

// The navigation, one row of three dark pills (Logo | Tabs | Search): the orb
// logo with "Trove", the segmented tabs, and the search button with its ⌘K
// hint. The row never changes size or position. Search opens on the row
// itself: the results surface (SearchPanel) paints the pill material across
// the whole row and extends it downward, the three pills fade out except the
// orb, and the field takes the row where "Trove" was.
export default function Header({ onLogo, activeTab, onSelectTab }) {
  const search = useSearch();
  const open = Boolean(search?.open);
  const mounted = search ? search.phase !== 'closed' : false;
  const [hover, setHover] = useState(false);
  const orbState = open ? 'thinking' : hover ? 'hover' : 'idle';
  return (
    <header className={`header${open ? ' is-search' : ''}`}>
      <div className="header__row">
        <div className="nav-pill nav-pill--logo">
          <span className={`nav-pill__bg chrome-pill${open ? ' is-faded' : ''}`} aria-hidden="true" />
          <button type="button" className="logo" onClick={onLogo} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} aria-label="Trove, go to the first tab">
            <TroveOrb size={22} state={orbState} className="logo__orb" />
            <span className={`logo__text${open ? ' is-faded' : ''}`}>Trove</span>
          </button>
        </div>
        <Tabs activeTab={activeTab} onSelectTab={onSelectTab} />
        <div className={`nav-pill nav-pill--search chrome-pill${open ? ' is-faded' : ''}`}>
          <button type="button" className="search-button" onClick={search?.openSearch} aria-label={`Search (${modLabel('K')})`} tabIndex={open ? -1 : 0} aria-hidden={open || undefined}>
            <SearchIcon />
            <span className="search-button__hint hide-on-touch" aria-hidden="true">{modLabel('K')}</span>
          </button>
        </div>
        {mounted && <SearchField />}
      </div>
      {mounted && <SearchPanel />}
    </header>
  );
}
