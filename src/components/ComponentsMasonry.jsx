import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TagFilterContext } from './Card.jsx';
import PreviewImage from './PreviewImage.jsx';
import ContextMenu from './canvas/ContextMenu.jsx';
import { ChevronDownIcon, CloseIcon } from './Icons.jsx';
import { tagSlug } from '../lib/references.js';
import { addRecent } from '../lib/search.js';
import { linkEntries, useCardMenu, useLongPress } from './CardMenu.jsx';

// The Components tab: a row of tag pills (the 10 most used, the rest under
// "More") and one masonry grid of image-only cards in data-file order. Cards
// cycle tall (4:5), medium (1:1) and short (4:3) by position; placement is
// computed here (each card goes into the shortest column), so order and
// heights are fixed and nothing shifts while images load. The name and tags
// appear on hover or keyboard focus (always on touch).
const RATIOS = [5 / 4, 1, 3 / 4]; // height / width: tall, medium, short
const GAP = 16;
const columnsFor = (w) => (w >= 1025 ? 3 : w >= 641 ? 2 : 1);
const touch = () => typeof matchMedia !== 'undefined' && matchMedia('(hover: none)').matches;

function MasonryCard({ item, style, priority, onMenu }) {
  const press = useLongPress(onMenu);
  return (
    <a className="mcard" style={style} href={item.url} target="_blank" rel="noopener noreferrer" aria-label={item.name} onClick={() => addRecent(`item:${item.key}`)} {...press} onContextMenu={onMenu}>
      <span className="mcard__shot">
        <span className="card__clip"><PreviewImage item={item} className="card__img" priority={priority} lazy={!priority} iconSize={24} /></span>
      </span>
      <span className="mcard__text" aria-hidden="true">
        <span className="mcard__name">{item.name}</span>
        {item.tags?.length > 0 && (
          <span className="mcard__tags">
            {item.tags.slice(0, 3).map((t) => (
              <span key={t} className="mcard__tag">{t}</span>
            ))}
          </span>
        )}
      </span>
    </a>
  );
}

export default function ComponentsMasonry({ items }) {
  const { tag, setTag } = useContext(TagFilterContext);
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  const [more, setMore] = useState(null);
  const moreBtn = useRef(null);
  const { openMenu, element: menuEl } = useCardMenu();

  // Tags by use, the 10 most used as pills, the rest under "More".
  const tags = useMemo(() => {
    const map = new Map();
    for (const it of items) for (const t of it.tags || []) { const slug = tagSlug(t); if (!map.has(slug)) map.set(slug, { slug, label: t, n: 0 }); map.get(slug).n += 1; }
    return [...map.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
  }, [items]);
  const top = tags.slice(0, 10);
  const rest = tags.slice(10);
  const activeInRest = rest.find((t) => t.slug === tag);
  const shown = useMemo(() => (tag ? items.filter((it) => (it.tags || []).some((t) => tagSlug(t) === tag)) : items), [items, tag]);

  // Container width, debounced 100ms on resize.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setWidth(el.clientWidth);
    let t = null;
    const ro = new ResizeObserver(() => {
      clearTimeout(t);
      t = setTimeout(() => setWidth(el.clientWidth), 100);
    });
    ro.observe(el);
    return () => {
      clearTimeout(t);
      ro.disconnect();
    };
  }, []);

  // Placement: fixed heights from the ratios, each card into the shortest column.
  const layout = useMemo(() => {
    if (!width) return { cards: [], height: 0 };
    const cols = columnsFor(window.innerWidth);
    const colW = (width - GAP * (cols - 1)) / cols;
    const heights = new Array(cols).fill(0);
    const cards = shown.map((item, i) => {
      const h = Math.round(colW * RATIOS[i % RATIOS.length]);
      let c = 0;
      for (let k = 1; k < cols; k += 1) if (heights[k] < heights[c]) c = k;
      const style = { left: Math.round(c * (colW + GAP)), top: Math.round(heights[c]), width: Math.round(colW), height: h };
      heights[c] += h + GAP;
      return { item, style };
    });
    return { cards, height: Math.max(0, ...heights.map((h) => h - GAP)) };
  }, [width, shown]);

  useEffect(() => {
    const el = ref.current;
    if (el) el.classList.toggle('is-touch', touch());
  }, []);

  const pick = (slug) => setTag(tag === slug ? null : slug);

  return (
    <div className="masonry-wrap">
      <div className="mpills" role="group" aria-label="Filter by tag">
        {top.map((t) => {
          const active = tag === t.slug;
          return (
            <button key={t.slug} type="button" className={`mpill${active ? ' is-active' : ''}`} aria-pressed={active} onClick={() => pick(t.slug)}>
              {t.label}
              {active && <CloseIcon width={12} height={12} />}
            </button>
          );
        })}
        {rest.length > 0 && (
          <button ref={moreBtn} type="button" className={`mpill${activeInRest ? ' is-active' : ''}`} aria-haspopup="menu" aria-expanded={Boolean(more)} onClick={() => { const r = moreBtn.current.getBoundingClientRect(); setMore({ x: r.left, y: r.bottom + 4 }); }}>
            {activeInRest ? activeInRest.label : 'More'}
            {activeInRest ? <CloseIcon width={12} height={12} onClick={(e) => { e.stopPropagation(); setTag(null); }} /> : <ChevronDownIcon width={12} height={12} />}
          </button>
        )}
        {more && <ContextMenu x={more.x} y={more.y} label="More tags" onClose={() => setMore(null)} entries={rest.map((t) => ({ label: t.label, trailing: t.n, selected: tag === t.slug, onSelect: () => pick(t.slug) }))} />}
      </div>

      <div className="masonry" ref={ref} style={{ height: layout.height }}>
        {layout.cards.map(({ item, style }, i) => (
          <MasonryCard key={item.key} item={item} style={style} priority={i < 8} onMenu={(e) => openMenu(e, linkEntries(item), item.name)} />
        ))}
      </div>
      {shown.length === 0 && <p className="content__empty">No components with this tag.</p>}
      {menuEl}
    </div>
  );
}
