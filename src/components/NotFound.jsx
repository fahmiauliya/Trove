// A path the site has no page for (Vercel sends every path to index.html): one line,
// and the way back to Bookmarks, in the same shell as the other pages.
import { useEffect } from 'react';

export default function NotFound({ onHome }) {
  useEffect(() => {
    document.title = 'Page not found · Trove';
  }, []);
  return (
    <main>
      <section className="soon soon--missing container" aria-labelledby="missing-title">
        <div className="soon__inner">
          <p className="soon__code num" aria-hidden="true">404</p>
          <h1 className="soon__title" id="missing-title">
            This page isn&rsquo;t in Trove
          </h1>
          <p className="soon__text">The link may be old or mistyped. Everything else is one tab away.</p>
          <div className="soon__actions">
            <a
              className="v2-btn v2-btn--dark"
              href="/#bookmarks"
              onClick={(e) => {
                if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                onHome();
              }}
            >
              Browse Bookmarks
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
