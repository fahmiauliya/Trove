import { useState } from 'react';
import { SearchIcon } from './Icons.jsx';
import { modLabel } from '../lib/platform.js';
import { SearchField, SearchPanel, useSearch } from './Search.jsx';
import TroveOrb from './TroveOrb.jsx';
import Tabs from './Tabs.jsx';

// The navigation, one centred row: the orb mark, the segmented tabs pill and a
// search icon. Only the tabs wear the dark chrome; the mark and the icon sit on
// the page in the text colour, in 36px squares, so the pill is exactly centred.
// The row never changes size or position. Search opens on the row itself: the
// results surface (SearchPanel) paints the dark material across the whole row
// and extends it downward, the tabs and the icon fade, the orb eases from dark
// tiles to light ones and stays, and the field takes the row beside it.
export default function Header({ onLogo, activeTab, onSelectTab }) {
  const search = useSearch();
  const open = Boolean(search?.open);
  const mounted = search ? search.phase !== 'closed' : false;
  const [hover, setHover] = useState(false);
  const orbState = open ? 'thinking' : hover ? 'hover' : 'idle';
  const shortcut = modLabel('K');
  return (
    <header className={`header${open ? ' is-search' : ''}`}>
      <div className="header__row">
        <button type="button" className="nav-mark glass" onClick={onLogo} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} aria-label="Trove, go to the first tab" title="Trove">
          <TroveOrb size={26} state={orbState} tone={open ? 'light' : 'dark'} />
        </button>
        <Tabs activeTab={activeTab} onSelectTab={onSelectTab} />
        <button type="button" className={`nav-icon glass${open ? ' is-faded' : ''}`} onClick={search?.openSearch} aria-label={`Search (${shortcut})`} title={`Search  ${shortcut}`} tabIndex={open ? -1 : 0} aria-hidden={open || undefined}>
          <SearchIcon width={18} height={18} />
        </button>
        {mounted && <SearchField />}
      </div>
      {mounted && <SearchPanel />}
    </header>
  );
}
