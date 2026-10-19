import { SearchIcon } from './Icons.jsx';
import { modLabel } from '../lib/platform.js';
import { SearchField, useSearch } from './Search.jsx';

// Fixed dark pill (Figma 559:21425): the logo on the left and the search
// button with its ⌘K hint on the right. While search is open the pill widens
// and holds the search field instead.
export default function Header({ onLogo }) {
  const search = useSearch();
  const open = Boolean(search?.open);
  return (
    <header className={`header chrome-pill${open ? ' is-search' : ''}`}>
      <div className="header__inner">
        <button type="button" className="logo" onClick={onLogo} aria-label="Trove, go to the first tab">
          <span className="logo__mark" aria-hidden="true">T</span>
          {!open && <span className="logo__text">Trove</span>}
        </button>
        {open ? (
          <SearchField />
        ) : (
          <button type="button" className="search-button" onClick={search?.openSearch} aria-label={`Search (${modLabel('K')})`}>
            <SearchIcon />
            <span className="search-button__hint hide-on-touch" aria-hidden="true">{modLabel('K')}</span>
          </button>
        )}
      </div>
    </header>
  );
}
