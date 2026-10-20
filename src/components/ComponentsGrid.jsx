import { useContext, useMemo, useRef, useState } from 'react';
import Card, { TagFilterContext } from './Card.jsx';
import ContextMenu from './canvas/ContextMenu.jsx';
import { ChevronDownIcon, CloseIcon } from './Icons.jsx';
import { tagSlug } from '../lib/references.js';
import { useRowHeightCheck } from '../lib/layoutChecks.js';
import { linkEntries, useCardMenu } from './CardMenu.jsx';

// The Components tab: a row of tag pills (the 10 most used, the rest under
// "More") and one grid of cards in data-file order. Each card shows the
// screenshot, then the library's logo beside its name and the creator under it.
export default function ComponentsGrid({ items }) {
  const { tag, setTag } = useContext(TagFilterContext);
  const [more, setMore] = useState(null);
  const moreBtn = useRef(null);
  const gridRef = useRef(null);
  const { openMenu, element: menuEl } = useCardMenu();

  const tags = useMemo(() => {
    const map = new Map();
    for (const it of items) for (const t of it.tags || []) { const slug = tagSlug(t); if (!map.has(slug)) map.set(slug, { slug, label: t, n: 0 }); map.get(slug).n += 1; }
    return [...map.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
  }, [items]);
  const top = tags.slice(0, 10);
  const rest = tags.slice(10);
  const activeInRest = rest.find((t) => t.slug === tag);
  const shown = useMemo(() => (tag ? items.filter((it) => (it.tags || []).some((t) => tagSlug(t) === tag)) : items), [items, tag]);
  const pick = (slug) => setTag(tag === slug ? null : slug);
  useRowHeightCheck(gridRef, [shown]);

  return (
    <div className="components">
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

      {shown.length ? (
        <div className="card-grid" ref={gridRef}>
          {shown.map((item, i) => (
            <Card key={item.key} item={item} priority={i < 8} brand onMenu={(e) => openMenu(e, linkEntries(item), item.name)} />
          ))}
        </div>
      ) : (
        <p className="content__empty">No components with this tag.</p>
      )}
      {menuEl}
    </div>
  );
}
