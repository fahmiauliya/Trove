import { useLayoutEffect, useRef } from 'react';
import { SHOW_SOCIALS, socials } from '../data/references.js';
import { socialIcons } from './Icons.jsx';
import WhatsNewLink from './WhatsNewLink.jsx';

// The footer under a desktop sidebar (Figma "Footer/Sidebar"): What's new and the
// social links (hidden until SHOW_SOCIALS is true).
export function SideFoot() {
  return (
    <footer className="bm-side__foot">
      <p className="bm-side__meta">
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
  );
}

// A desktop sidebar list like Bookmarks' page types (Figma "Sidebar/Components",
// "Sidebar/Open Source"): a title, All with the total, then one row per entry with
// its count, and the sidebar footer. `items` is [{ id, label, n, on }].
export function SideList({ id, title, total, allOn, onAll, items, onPick }) {
  return (
    <aside className="bm-side side-list" aria-label={title}>
      <div className="bm-side__inner">
        <p className="bm-side__title" id={`${id}-title`}>
          {title}
        </p>
        <div className="bm-side__list" role="group" aria-labelledby={`${id}-title`}>
          <button type="button" className="bm-side__item" aria-pressed={allOn} onClick={onAll}>
            <span className="bm-side__label">All</span>
            <span className="bm-side__count num">{total}</span>
          </button>
          {items.map((it) => (
            <button key={it.id} type="button" className="bm-side__item" aria-pressed={it.on} onClick={() => onPick(it.id)}>
              <span className="bm-side__label">{it.label}</span>
              <span className="bm-side__count num">{it.n}</span>
            </button>
          ))}
        </div>
        <SideFoot />
      </div>
    </aside>
  );
}

// The same choice below 1024px: one row of tabs that scrolls sideways (Figma
// phone screens), the chosen one kept in view.
export function SideTabs({ label, allOn, onAll, items, onPick }) {
  const ref = useRef(null);
  const key = items.filter((it) => it.on).map((it) => it.id).join(',');
  useLayoutEffect(() => {
    const el = ref.current;
    const sel = el?.querySelector('[aria-pressed="true"]');
    if (!el || !sel || el.scrollWidth <= el.clientWidth + 1) return;
    el.scrollLeft = Math.max(0, sel.offsetLeft - (el.clientWidth - sel.offsetWidth) / 2);
  }, [key]);
  return (
    <div className="ptypes side-tabs" ref={ref}>
      <div className="ptypes__track" role="group" aria-label={label}>
        <button type="button" className="ptab" aria-pressed={allOn} onClick={onAll}>
          All
        </button>
        {items.map((it) => (
          <button key={it.id} type="button" className="ptab" aria-pressed={it.on} onClick={() => onPick(it.id)}>
            {it.label}
          </button>
        ))}
      </div>
    </div>
  );
}
