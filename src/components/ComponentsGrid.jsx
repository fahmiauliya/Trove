import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TagFilterContext } from './Card.jsx';
import PreviewImage from './PreviewImage.jsx';
import ContextMenu from './canvas/ContextMenu.jsx';
import SiteIcon from './SiteIcon.jsx';
import { ChevronDownIcon, CloseIcon } from './Icons.jsx';
import { isNew, tagSlug } from '../lib/references.js';
import { addRecent } from '../lib/search.js';
import { linkEntries, useCardMenu, useLongPress } from './CardMenu.jsx';

// The Components tab: a row of tag pills (the 10 most used, the rest under
// "More") and a masonry of tiles in data-file order. Each tile is one
// component from the library, captured on its own background (a short looping
// video, or a still) in the proportions it was captured in. The tiles are
// placed here (each into the shortest column) from the media sizes in the data
// file, so nothing moves while media loads. Under the media a foot row holds
// two chips: the creator (avatar and name, linking to their profile) on the
// left and the library (logo and name, linking to the site) on the right. Several tags can
// be selected at once (a tile shows only when it has all of them); the filter is
// kept as comma-separated slugs in the shared tag state and the URL.
const GAP = 16;
// A tile takes its media's background; below this luminance it is a dark
// tile and the chips switch to their dark look.
const isDark = (hex) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.4;
};
const INSET = 9; // the tile's 1px line plus 8px padding around the media; matches .ftile
const FOOT = 40; // under the media: 8px gap and 32px chips; matches .ftile__foot
const columnsFor = (w) => (w >= 1200 ? 4 : w >= 860 ? 3 : w >= 560 ? 2 : 1);
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// The video plays while at least a quarter of it is on screen and the tab is
// visible. With reduced motion it stays on its poster and only plays while
// hovered or focused. The poster is the first frame, so the hand-over from
// the image to the moving picture is invisible.
function TileVideo({ media, priority }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v) return undefined;
    let visible = false;
    const sync = () => {
      const should = visible && !document.hidden && !reduced();
      if (should) v.play().catch(() => {});
      else v.pause();
    };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }, { threshold: 0.25 });
    io.observe(v);
    document.addEventListener('visibilitychange', sync);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);
  const hoverPlay = (on) => {
    if (!reduced()) return;
    const v = ref.current;
    if (!v) return;
    if (on) v.play().catch(() => {});
    else v.pause();
  };
  return (
    <>
      <img className="ftile__media" src={media.poster} alt="" width={media.w} height={media.h} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async" />
      <video
        ref={ref}
        className={`ftile__media ftile__video${ready ? ' is-ready' : ''}`}
        src={media.video}
        poster={media.poster}
        width={media.w}
        height={media.h}
        muted
        loop
        playsInline
        preload={priority ? 'auto' : 'metadata'}
        disablePictureInPicture
        tabIndex={-1}
        aria-hidden="true"
        onPlaying={() => setReady(true)}
        onMouseEnter={() => hoverPlay(true)}
        onMouseLeave={() => hoverPlay(false)}
      />
    </>
  );
}

function Tile({ item, style, priority, onMenu }) {
  const media = item.media;
  const press = useLongPress(onMenu);
  const fresh = isNew(item.added);
  const open = () => addRecent(`item:${item.key}`);
  const dark = isDark(media?.bg);
  return (
    <article className={`ftile${dark ? ' is-dark' : ''}`} style={media?.bg ? { ...style, background: media.bg } : style} data-key={item.key} {...press} onContextMenu={onMenu}>
      <a className="ftile__frame" href={item.url} target="_blank" rel="noopener noreferrer" aria-label={item.name} style={media?.bg ? { background: media.bg } : undefined} onClick={open}>
        {media?.video ? (
          <TileVideo media={media} priority={priority} />
        ) : media?.image ? (
          <img className="ftile__media" src={media.image} alt="" width={media.w} height={media.h} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async" />
        ) : (
          <span className="ftile__shot">
            <span className="card__clip"><PreviewImage item={item} className="card__img" priority={priority} lazy={!priority} iconSize={24} /></span>
          </span>
        )}
      </a>
      {fresh && <span className="ftile__new">New</span>}
      <div className="ftile__foot">
        {item.creator && (
          <a className="ftile__chip ftile__who" href={item.creator.url} target="_blank" rel="noopener noreferrer" title={`${item.creator.name}'s profile`}>
            {item.creator.avatar ? <img className="ftile__avatar" src={item.creator.avatar} alt="" width={20} height={20} loading="lazy" decoding="async" /> : null}
            <span className="ftile__chip-text">{item.creator.name}</span>
          </a>
        )}
        <a className="ftile__chip ftile__brand" href={item.url} target="_blank" rel="noopener noreferrer" title={item.domain} onClick={open}>
          {item.logo ? <img className="ftile__logo" src={item.logo} alt="" width={20} height={20} loading="lazy" decoding="async" /> : <SiteIcon name={item.name} domain={item.domain} size={20} />}
          <span className="ftile__chip-text">{item.name}</span>
        </a>
      </div>
    </article>
  );
}

export default function ComponentsGrid({ items }) {
  const { tag, setTag } = useContext(TagFilterContext);
  const [more, setMore] = useState(null);
  const moreBtn = useRef(null);
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  const { openMenu, element: menuEl } = useCardMenu();

  const tags = useMemo(() => {
    const map = new Map();
    for (const it of items) for (const t of it.tags || []) { const slug = tagSlug(t); if (!map.has(slug)) map.set(slug, { slug, label: t, n: 0 }); map.get(slug).n += 1; }
    return [...map.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
  }, [items]);
  const top = tags.slice(0, 10);
  const rest = tags.slice(10);
  const selected = useMemo(() => (tag ? tag.split(',').filter(Boolean) : []), [tag]);
  const isOn = (slug) => selected.includes(slug);
  const activeInRest = rest.filter((t) => isOn(t.slug));
  const shown = useMemo(() => {
    if (!selected.length) return items;
    return items.filter((it) => {
      const slugs = (it.tags || []).map(tagSlug);
      return selected.every((slug) => slugs.includes(slug));
    });
  }, [items, selected]);
  const pick = (slug) => {
    const next = isOn(slug) ? selected.filter((s) => s !== slug) : [...selected, slug];
    setTag(next.length ? next.join(',') : null);
  };
  const clearRest = () => {
    const next = selected.filter((s) => !rest.some((t) => t.slug === s));
    setTag(next.length ? next.join(',') : null);
  };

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

  // Placement: each tile's height is its inset media's proportions (16:10
  // for a plain screenshot) plus the frame and foot; it goes into the
  // shortest column.
  const layout = useMemo(() => {
    if (!width) return { tiles: [], height: 0 };
    const cols = columnsFor(width);
    const colW = (width - GAP * (cols - 1)) / cols;
    const heights = new Array(cols).fill(0);
    const tiles = shown.map((item) => {
      const m = item.media;
      const h = Math.round((colW - INSET * 2) / (m ? m.w / m.h : 1.6)) + INSET * 2 + FOOT;
      let c = 0;
      for (let k = 1; k < cols; k += 1) if (heights[k] < heights[c]) c = k;
      const style = { left: Math.round(c * (colW + GAP)), top: Math.round(heights[c]), width: Math.round(colW), height: h };
      heights[c] += h + GAP;
      return { item, style };
    });
    return { tiles, height: Math.max(0, ...heights.map((h) => h - GAP)) };
  }, [width, shown]);

  return (
    <div className="components">
      <div className="mpills" role="group" aria-label="Filter by tag">
        {top.map((t) => {
          const active = isOn(t.slug);
          return (
            <button key={t.slug} type="button" className={`mpill${active ? ' is-active' : ''}`} aria-pressed={active} onClick={() => pick(t.slug)}>
              {t.label}
              {active && <CloseIcon width={12} height={12} />}
            </button>
          );
        })}
        {rest.length > 0 && (
          <button ref={moreBtn} type="button" className={`mpill${activeInRest.length ? ' is-active' : ''}`} aria-haspopup="menu" aria-expanded={Boolean(more)} onClick={() => { const r = moreBtn.current.getBoundingClientRect(); setMore({ x: r.left, y: r.bottom + 4 }); }}>
            {activeInRest.length ? activeInRest.map((t) => t.label).join(', ') : 'More'}
            {activeInRest.length ? <CloseIcon width={12} height={12} onClick={(e) => { e.stopPropagation(); clearRest(); }} /> : <ChevronDownIcon width={12} height={12} />}
          </button>
        )}
        {more && <ContextMenu x={more.x} y={more.y} label="More tags" onClose={() => setMore(null)} entries={rest.map((t) => ({ label: t.label, trailing: t.n, selected: isOn(t.slug), onSelect: () => pick(t.slug) }))} />}
      </div>

      <div className="fgrid" ref={ref} style={{ height: layout.height }}>
        {layout.tiles.map(({ item, style }, i) => (
          <Tile key={item.key} item={item} style={style} priority={i < 8} onMenu={(e) => openMenu(e, linkEntries(item), item.name)} />
        ))}
      </div>
      {width > 0 && shown.length === 0 && <p className="content__empty">{selected.length > 1 ? 'No components with all of these tags.' : 'No components with this tag.'}</p>}
      {menuEl}
    </div>
  );
}
