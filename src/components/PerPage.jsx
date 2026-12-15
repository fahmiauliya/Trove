import { useEffect, useState } from 'react';
import { PER_EVENT, PER_PAGE_OPTIONS, readPer, setPer } from '../lib/pagination.js';

// The page size, shared by the list and the footer control.
export function usePerPage() {
  const [per, setState] = useState(() => readPer(window.location.search));
  useEffect(() => {
    const on = (e) => setState(e.detail || readPer(window.location.search));
    const pop = () => setState(readPer(window.location.search));
    window.addEventListener(PER_EVENT, on);
    window.addEventListener('popstate', pop);
    return () => {
      window.removeEventListener(PER_EVENT, on);
      window.removeEventListener('popstate', pop);
    };
  }, []);
  return per;
}

// "Per page" in the footer (Figma "Per page"): 12 · 24 · 48 in a grey track, the
// chosen one raised. Shown on Bookmarks only, where the list has pages.
export default function PerPage({ className = '' }) {
  const per = usePerPage();
  return (
    <div className={`perpage${className ? ` ${className}` : ''}`}>
      <span className="perpage__label" id="perpage-label">
        Per page
      </span>
      <div className="perpage__track" role="radiogroup" aria-labelledby="perpage-label">
        {PER_PAGE_OPTIONS.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={per === n} className="perpage__opt num" onClick={() => setPer(n)}>
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}
