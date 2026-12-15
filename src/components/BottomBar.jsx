import { V2SearchIcon } from './V2Icons.jsx';
import { modLabel, useDesktop } from '../lib/platform.js';
import { SearchPanel, useSearch } from './Search.jsx';
import Tabs from './Tabs.jsx';

// The main tabs and search, floating at the bottom centre (Figma "Nav/Bottom bar"):
// the tabs in a grey track on desktop and a glass one on phones, the search button
// beside them. Nothing is drawn behind the bar. It stays put while the page scrolls.
// Search opens as the same window as before (SearchPanel).
export default function BottomBar({ activeTab, onSelectTab }) {
  const search = useSearch();
  const mounted = search ? search.phase !== 'closed' : false;
  const shortcut = modLabel('K');
  // On desktop the tabs and search live in the top bar; only the search window stays here.
  const desktop = useDesktop();
  return (
    <>
      {!desktop && (
      <div className="bbar">
        <div className="bbar__row">
          <span className="bbar__spacer" aria-hidden="true" />
          <Tabs activeTab={activeTab} onSelectTab={onSelectTab} />
          <button type="button" className="v2-iconbtn bbar__search" onClick={search?.openSearch} aria-label={`Search (${shortcut})`} title={`Search  ${shortcut}`}>
            <V2SearchIcon />
          </button>
        </div>
      </div>
      )}
      {mounted && <SearchPanel />}
    </>
  );
}
