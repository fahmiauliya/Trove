import { useState } from 'react';
import { SearchIcon } from './Icons.jsx';
import { modLabel } from '../lib/platform.js';
import { SearchPanel, useSearch } from './Search.jsx';
import TroveOrb from './TroveOrb.jsx';
import Tabs from './Tabs.jsx';

// The navigation, one centred row: the orb mark, the segmented tabs pill and a
// search icon. Only the tabs wear the dark chrome; the mark and the icon sit on
// the page in the text colour, in 36px squares, so the pill is exactly centred.
// The row never changes size or position. Search opens as a white window over
// the dimmed page (SearchPanel, rendered into <body>).
export default function Header({ onLogo, activeTab, onSelectTab }) {
  const search = useSearch();
  const open = Boolean(search?.open);
  const mounted = search ? search.phase !== 'closed' : false;
  const [hover, setHover] = useState(false);
  const orbState = open ? 'thinking' : hover ? 'hover' : 'idle';
  const shortcut = modLabel('K');
  return (
    <header className="header">
      <div className="header__row">
        <button type="button" className="nav-mark glass" onClick={onLogo} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} aria-label="Trove, go to the first tab" title="Trove">
          <TroveOrb size={26} state={orbState} tone="dark" />
        </button>
        <Tabs activeTab={activeTab} onSelectTab={onSelectTab} />
        <button type="button" className="nav-icon glass" onClick={search?.openSearch} aria-label={`Search (${shortcut})`} title={`Search  ${shortcut}`}>
          <SearchIcon width={18} height={18} />
        </button>
      </div>
      {mounted && <SearchPanel />}
    </header>
  );
}
