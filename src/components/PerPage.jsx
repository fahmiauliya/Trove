import { useEffect, useState } from 'react';
import { V2ChevronDown } from './V2Icons.jsx';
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

// "Per page" beside the page numbers (Figma "Per page"): plain text with a chevron,
// like Most recent, that opens the 12 / 24 / 48 choice as a dropdown.
export default function PerPage({ className = '' }) {
  const per = usePerPage();
  return (
    <label className={`perpage${className ? ` ${className}` : ''}`}>
      <span className="visually-hidden">Bookmarks per page</span>
      <select className="perpage__select num" value={per} onChange={(e) => setPer(Number(e.target.value))}>
        {PER_PAGE_OPTIONS.map((n) => (
          <option key={n} value={n}>
            {n} per page
          </option>
        ))}
      </select>
      <V2ChevronDown aria-hidden="true" />
    </label>
  );
}
