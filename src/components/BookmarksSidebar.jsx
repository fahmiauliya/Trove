import { SHOW_SOCIALS, socials } from '../data/references.js';
import { PAGE_TYPES } from '../lib/bookmarkFilters.js';
import { socialIcons } from './Icons.jsx';
import WhatsNewLink from './WhatsNewLink.jsx';

// The page types the list always offers (the Figma sidebar); others show once they
// have bookmarks, and a chosen one always shows so it can be turned off. Other is last.
const CORE_TYPES = new Set(['landing', 'portfolio', 'blog', 'ecommerce', 'about', 'career', 'sign-up', 'other']);

// Desktop Bookmarks (1024px and up, Figma "Sidebar/Page types" + "Footer/Sidebar"):
// "Page type", All and the types with their counts, one at a time (a click on the
// chosen one, or All, shows all again); under them the footer. It stays in view while
// the grid scrolls. Below 1024px the page types sit in the top bar instead.
export default function BookmarksSidebar({ filter, counts, onPick, onAll }) {
  const types = PAGE_TYPES.filter(([id]) => CORE_TYPES.has(id) || counts?.[id] > 0 || filter.types.includes(id));
  const ordered = [...types.filter(([id]) => id !== 'other'), ...types.filter(([id]) => id === 'other')];
  const total = Object.values(counts || {}).reduce((a, b) => a + b, 0);
  const year = new Date().getFullYear();
  return (
    <aside className="bm-side" aria-label="Page types">
      <div className="bm-side__inner">
        <p className="bm-side__title" id="bm-side-title">
          Page type
        </p>
        <div className="bm-side__list" role="group" aria-labelledby="bm-side-title">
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
        <footer className="bm-side__foot">
          <p className="bm-side__meta">
            © {year} Trove
            <span aria-hidden="true">·</span>
            <WhatsNewLink className="bm-side__new" />
          </p>
          {SHOW_SOCIALS && socials.length > 0 && (
            <div className="bm-side__socials">
              {socials.map((s) => {
                const Icon = socialIcons[s.id] || socialIcons.website;
                return (
                  <a key={s.id} className="bm-side__social" href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label} title={s.label}>
                    <Icon width={16} height={16} />
                  </a>
                );
              })}
            </div>
          )}
        </footer>
      </div>
    </aside>
  );
}
