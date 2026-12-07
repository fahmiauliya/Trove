import { LockIcon } from './Icons.jsx';

// A locked tab's page (#visuals for now): a lock, one line, and the way back to
// Bookmarks or Components. The tab's own content never renders.
export default function ComingSoon({ tab, onSelectTab }) {
  return (
    <section className="soon container" aria-labelledby="soon-title">
      <div className="soon__inner">
        <span className="soon__icon" aria-hidden="true">
          <LockIcon width={22} height={22} />
        </span>
        <h1 className="soon__title" id="soon-title">
          {tab.label} is coming soon
        </h1>
        <p className="soon__text">We&rsquo;re still collecting and sorting the visual resources. Check back soon.</p>
        <div className="soon__actions">
          <button type="button" className="bm-button bm-button--dark" onClick={() => onSelectTab('bookmarks')}>
            Browse Bookmarks
          </button>
          <button type="button" className="bm-button bm-button--light" onClick={() => onSelectTab('components')}>
            Components
          </button>
        </div>
      </div>
    </section>
  );
}
