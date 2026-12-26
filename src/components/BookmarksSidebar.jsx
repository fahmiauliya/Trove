import { PAGE_TYPES } from '../lib/bookmarkFilters.js';
import { SideFoot, SideThumb } from './SideList.jsx';

// The page types the list always offers (the Figma sidebar); others show once they
// have bookmarks, and a chosen one always shows so it can be turned off. Other is last.
const CORE_TYPES = new Set(['landing', 'portfolio', 'blog', 'ecommerce', 'about', 'career', 'sign-up', 'other']);

// Desktop Bookmarks (1024px and up, Figma "Sidebar/Page types" + "Footer/Sidebar"):
// "Page type", All and the types with their counts, one at a time (a click on the
// chosen one, or All, shows all again); under them the footer. It stays in view while
// the grid scrolls. The footer holds What's new and the social links. Below 1024px the page types sit in the top bar instead.
export default function BookmarksSidebar({ filter, counts, onPick, onAll }) {
  const types = PAGE_TYPES.filter(([id]) => CORE_TYPES.has(id) || counts?.[id] > 0 || filter.types.includes(id));
  const ordered = [...types.filter(([id]) => id !== 'other'), ...types.filter(([id]) => id === 'other')];
  const total = Object.values(counts || {}).reduce((a, b) => a + b, 0);
  return (
    <aside className="bm-side" aria-label="Page types">
      <div className="bm-side__inner">
        <p className="bm-side__title" id="bm-side-title">
          Page type
        </p>
        <div className="bm-side__list" role="group" aria-labelledby="bm-side-title">
          <SideThumb chosen={filter.types.join(',')} />
          <button type="button" className="bm-side__item" aria-pressed={!filter.types.length} onClick={onAll}>
            <span className="bm-side__label">All</span>
            <span className="bm-side__count num">{total}</span>
          </button>
          {ordered.map(([id, label]) => {
            const n = counts?.[id] || 0;
            return (
              <button key={id} type="button" className={`bm-side__item${n ? '' : ' is-empty'}`} aria-pressed={filter.types.includes(id)} onClick={() => onPick(id)}>
                <span className="bm-side__label">{label}</span>
                <span className="bm-side__count num">{n}</span>
              </button>
            );
          })}
        </div>
        <SideFoot />
      </div>
    </aside>
  );
}
