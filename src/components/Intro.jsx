import { useEffect, useState } from 'react';
import WhatsNewLink from './WhatsNewLink.jsx';

// The title and the one paragraph under the header (Figma 559:21214):
// both 14px, the title medium, 12px apart, 560px wide, on the grid's left edge.
// The full intro shows once. Later visits get one line, "Design references,
// sorted clearly · About Trove"; About Trove opens the paragraph again (with
// Hide). The visit is remembered in localStorage; without storage every visit
// is a first visit. "What's new" (with a blue dot while there is something new) sits
// after About Trove on later visits; the first visit gets a quiet "See what's new" under
// the paragraph, without the dot. On phones the links take their own line.
export const INTRO_KEY = 'trove:intro-seen';

function seenBefore() {
  try {
    return localStorage.getItem(INTRO_KEY) === '1';
  } catch {
    return false;
  }
}

export default function Intro() {
  const [returning] = useState(seenBefore);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(INTRO_KEY, '1');
    } catch {
      /* storage blocked: the next visit is a first visit again */
    }
  }, []);

  const full = !returning || open;
  return (
    <section className={`intro container--wide${returning ? ' intro--short' : ''}`}>
      <p className="intro__title">
        <span className="intro__name">Design references, sorted clearly</span>
        {returning && (
          <span className="intro__links">
            <span className="intro__dot intro__dot--lead" aria-hidden="true">·</span>
            <button type="button" className="intro__toggle" aria-expanded={open} aria-controls="intro-text" onClick={() => setOpen((o) => !o)}>
              {open ? 'Hide' : 'About Trove'}
            </button>
            <span className="intro__dot" aria-hidden="true">·</span>
            <WhatsNewLink className="intro__link intro__new" />
          </span>
        )}
      </p>
      {full && (
        <p id="intro-text">
          A free collection of websites, components, open-source projects and visual resources for designers and
          builders. Hand-picked and kept simple.
        </p>
      )}
      {!returning && (
        <p className="intro__first">
          <WhatsNewLink className="intro__link intro__new" label="See what's new" dot={false} />
        </p>
      )}
    </section>
  );
}
