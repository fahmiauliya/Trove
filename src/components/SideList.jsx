import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CheckIcon16 } from './BookmarkIcons.jsx';
import { V2ChevronDown as ChevIcon } from './V2Icons.jsx';
import { SHOW_SOCIALS, socials } from '../data/references.js';
import { socialIcons } from './Icons.jsx';
import WhatsNewLink from './WhatsNewLink.jsx';

// The white "selected" row of a sidebar list as one piece that slides from the old
// choice to the new one (like the top bar's tab thumb), instead of jumping. Pass the
// key of the chosen row; the list gets `has-thumb` once the thumb is placed.
export function SideThumb({ chosen }) {
  const thumb = useRef(null);
  const placed = useRef(false);
  useLayoutEffect(() => {
    const el = thumb.current;
    const list = el?.parentElement;
    if (!list || !el) return undefined;
    const place = () => {
      const pressed = list.querySelectorAll('.bm-side__item[aria-pressed="true"]');
      // Several rows chosen at once (Components tags): each row keeps its own white.
      if (pressed.length !== 1) {
        el.style.opacity = '0';
        list.classList.remove('has-thumb');
        placed.current = false;
        return;
      }
      const on = pressed[0];
      if (!placed.current) el.style.transition = 'none';
      el.style.opacity = '1';
      el.style.height = `${on.offsetHeight}px`;
      el.style.transform = `translateY(${on.offsetTop}px)`;
      if (!placed.current) {
        el.getBoundingClientRect();
        el.style.transition = '';
        placed.current = true;
        list.classList.add('has-thumb');
      }
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(list);
    return () => ro.disconnect();
  }, [chosen]);
  return <span className="bm-side__thumb" ref={thumb} aria-hidden="true" />;
}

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
  const chosen = allOn ? '' : items.filter((it) => it.on).map((it) => it.id).join(',');
  return (
    <aside className="bm-side side-list" aria-label={title}>
      <div className="bm-side__inner">
        <p className="bm-side__title" id={`${id}-title`}>
          {title}
        </p>
        <div className="bm-side__list" role="group" aria-labelledby={`${id}-title`}>
          <SideThumb chosen={chosen} />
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

// The same choice on phones as plain text, like "Most recent" (Figma "Open Source —
// Phone 390"): "All ⌄" (or the chosen category) in place of the page title, opening
// a menu with every category, its count and a check on the chosen one.
export function SideMenu({ label, total, allOn, onAll, items, onPick }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    const key = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        ref.current?.querySelector('.bm-tbtn')?.focus();
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const els = [...(ref.current?.querySelectorAll('.bm-menu__item') || [])];
        const at = els.indexOf(document.activeElement);
        els[(at + (e.key === 'ArrowDown' ? 1 : els.length - 1)) % els.length]?.focus();
      }
    };
    document.addEventListener('pointerdown', away);
    window.addEventListener('keydown', key, true);
    ref.current?.querySelector('.bm-menu__item[aria-checked="true"]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);
  const chosen = items.find((it) => it.on);
  const choose = (fn) => {
    fn();
    setOpen(false);
    ref.current?.querySelector('.bm-tbtn')?.focus();
  };
  const rows = [{ id: 'all', label: 'All', n: total, on: allOn, fn: onAll }, ...items.map((it) => ({ ...it, fn: () => onPick(it.id) }))];
  return (
    <span className="bm-anchor side-menu" ref={ref}>
      <button type="button" className="bm-tbtn" aria-haspopup="menu" aria-expanded={open} aria-label={`${label}: ${chosen ? chosen.label : 'All'}`} onClick={() => setOpen((o) => !o)}>
        {chosen ? chosen.label : 'All'}
        <ChevIcon />
      </button>
      {open && (
        <div className="bm-pop bm-pop--menu side-menu__pop" role="menu" aria-label={label}>
          {rows.map((it) => (
            <button key={it.id} type="button" className="bm-menu__item" role="menuitemradio" aria-checked={it.on} onClick={() => choose(it.fn)}>
              <span className="side-menu__label">{it.label}</span>
              <span className="side-menu__n num">{it.n}</span>
              <span className="side-menu__check">{it.on && <CheckIcon16 />}</span>
            </button>
          ))}
        </div>
      )}
    </span>
  );
}
