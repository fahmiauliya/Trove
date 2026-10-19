import { SearchIcon } from './Icons.jsx';
import { modLabel } from '../lib/platform.js';

// Fixed 37px dark pill (Figma: Portfolio 2026, 559:21425): the logo on the
// left, the search button with its ⌘K hint on the right. Random (⌘E) and the
// request form stay reachable from the keyboard and the search dialog.
export default function Header({ onLogo, onOpenSearch }) {
  return (
    <header className="header chrome-pill">
      <div className="header__inner">
        <button type="button" className="logo" onClick={onLogo} aria-label="Trove, go to the first tab">
          <span className="logo__mark" aria-hidden="true">T</span>
          <span className="logo__text">Trove</span>
        </button>
        <button type="button" className="search-button" onClick={onOpenSearch} aria-label={`Search references (${modLabel('K')})`}>
          <SearchIcon />
          <span className="search-button__hint hide-on-touch" aria-hidden="true">{modLabel('K')}</span>
        </button>
      </div>
    </header>
  );
}
