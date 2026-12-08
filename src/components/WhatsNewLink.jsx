import { useEffect, useState } from 'react';
import { SEEN_EVENT, hasUnseen, listPath } from '../lib/updates.js';
import { navigate } from '../lib/bookmarkRoute.js';

// The "What's new" link on the intro line and in the footer. A small blue dot follows
// it until the visitor has opened the page since the newest entry was added
// (src/lib/updates.js keeps that date in localStorage).
export default function WhatsNewLink({ className = '', label = "What's new", dot = true }) {
  const [unseen, setUnseen] = useState(hasUnseen);
  useEffect(() => {
    const on = () => setUnseen(hasUnseen());
    window.addEventListener(SEEN_EVENT, on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener(SEEN_EVENT, on);
      window.removeEventListener('storage', on);
    };
  }, []);
  const show = dot && unseen;
  return (
    <a
      className={`wn-link ${className}`.trim()}
      href={listPath(null)}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(listPath(null));
        window.scrollTo({ top: 0 });
      }}
    >
      <span className="wn-link__text">{label}</span>
      {show && <span className="wn-dot" role="img" aria-label="New updates" />}
    </a>
  );
}
