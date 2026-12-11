import { pageList } from '../lib/pagination.js';
import { V2ChevronLeft, V2ChevronRight } from './V2Icons.jsx';

// Page numbers under the grid (Figma "Pagination"): Previous, the numbers in a grey
// track with the current page raised, Next. Previous and Next fade on the first and
// last page.
export default function Pagination({ page, total, onPage }) {
  if (total <= 1) return null;
  const first = page <= 1;
  const last = page >= total;
  return (
    <nav className="pager" aria-label="Pages">
      <button type="button" className="pager__step" onClick={() => onPage(page - 1)} disabled={first} aria-label="Previous page">
        <V2ChevronLeft />
      </button>
      <div className="pager__track">
        {pageList(page, total).map((n, i) =>
          n === '…' ? (
            <span key={`gap${i}`} className="pager__gap" aria-hidden="true">
              …
            </span>
          ) : (
            <button key={n} type="button" className="pager__num num" aria-current={n === page ? 'page' : undefined} aria-label={`Page ${n}`} onClick={() => onPage(n)}>
              {n}
            </button>
          )
        )}
      </div>
      <button type="button" className="pager__step" onClick={() => onPage(page + 1)} disabled={last} aria-label="Next page">
        <V2ChevronRight />
      </button>
    </nav>
  );
}
