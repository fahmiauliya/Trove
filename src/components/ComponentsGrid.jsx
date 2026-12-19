import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TagFilterContext } from './Card.jsx';
import PreviewImage from './PreviewImage.jsx';
import { SideList, SideTabs } from './SideList.jsx';
import SiteIcon from './SiteIcon.jsx';
import { SortMenu } from './BookmarkFilters.jsx';
import { getDomain, isNew, tagSlug } from '../lib/references.js';
import { addRecent } from '../lib/search.js';
import { useNearView } from '../lib/nearView.js';
import { fetchHigh, phoneSrc } from '../lib/phoneImage.js';
import { linkEntries, useCardMenu, useLongPress } from './CardMenu.jsx';

// The Components tab (Figma "Components"): on desktop the tags in the sidebar
// (All and every tag with its count), on phones as a row of tabs; a header row
// like Bookmarks (title, count, Most recent) and a masonry of tiles, 4 columns
// 12px apart on desktop. Each tile is one component from the library, captured on
// its own background (a short looping video, or a still), filling the tile edge
// to edge. A tile keeps its media's proportions, except very wide media
// (wider than WIDE), which sits in a fixed 5:4 tile on the media's colour, so the
// two chips along the bottom (who made it on the left; the library's logo on
// the right) land on that colour, never on the
// component. Tiles are placed here, each into the shortest column, from the
// media sizes in the data file, so nothing moves while media loads. Several
// tags can be selected at once (a tile shows only when it has all of them);
// the filter is kept as comma-separated slugs in the shared tag state and the URL.
const GAP = 12;
const WIDE = 1.45; // media wider than this (w / h) gets the fixed 5:4 tile
const WIDE_TILE = 4 / 5; // tile height / width for wide media
// A tile takes its media's background; below this luminance it is a dark
// tile and the chips switch to their dark look.
const isDark = (hex) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.4;
};
// A tile's height for a column width: the media's own proportions, or 5:4 for wide media.
export const tileHeight = (media, colW) => {
  const ratio = media ? media.w / media.h : 1.6;
  return Math.round(ratio > WIDE ? colW * WIDE_TILE : colW / ratio);
};
const columnsFor = (w) => (w >= 1000 ? 4 : w >= 700 ? 3 : w >= 480 ? 2 : 1);
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// The video plays while at least a quarter of it is on screen and the tab is
// visible. With reduced motion it stays on its poster and only plays while
// hovered or focused. The poster is the first frame, so the hand-over from
// the image to the moving picture is invisible.
//
// Nothing of the clip is fetched until its tile comes near the screen: the
// <video> gets its src only then (the poster <img> under it is enough to look
// right before that, and the video stays transparent until it plays). The
// first tiles preload the whole clip once near, the rest only its metadata.
function TileVideo({ media, priority, high }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  const near = useNearView(ref);
  useEffect(() => {
    const v = ref.current;
    if (!v || !near) return undefined;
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
  }, [near]);
  const hoverPlay = (on) => {
    if (!reduced()) return;
    const v = ref.current;
    if (!v) return;
    if (on) v.play().catch(() => {});
    else v.pause();
  };
  return (
    <>
      <img className="ftile__media" src={phoneSrc(media.poster, media.w)} alt="" width={media.w} height={media.h} loading={priority ? 'eager' : 'lazy'} fetchPriority={high ? 'high' : undefined} decoding="async" />
      <video
        ref={ref}
        className={`ftile__media ftile__video${ready ? ' is-ready' : ''}`}
        src={near ? media.video : undefined}
        width={media.w}
        height={media.h}
        muted
        loop
        playsInline
        preload={!near ? 'none' : priority ? 'auto' : 'metadata'}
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

function Tile({ item, style, priority, high, onMenu }) {
  const media = item.media;
  const press = useLongPress(onMenu);
  const fresh = isNew(item.added);
  const open = () => addRecent(`item:${item.key}`);
  // Media captured on plain white is multiplied onto the tile's grey, so every
  // tile has a card colour (Paper texture, Particle Object).
  const blend = Boolean(media?.blend);
  const bg = blend ? undefined : media?.bg;
  const dark = !blend && isDark(media?.bg);
  const wide = media ? media.w / media.h > WIDE : true;
  const cls = ['ftile', dark && 'is-dark', blend && 'is-blend', wide && 'is-wide', media?.anchor === 'top' && 'is-top'].filter(Boolean).join(' ');
  const site = item.site || item.name;
  const who = item.creator ? item.creator.name : site;
  const from = item.domain || getDomain(item.url);
  return (
    <article className={cls} style={bg ? { ...style, background: bg } : style} data-key={item.key} data-creator={item.creator ? '' : undefined} {...press} onContextMenu={onMenu}>
      <a className="ftile__frame" href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`${item.name}, by ${who}, on ${from}`} onClick={open}>
        {media?.video ? (
          <TileVideo media={media} priority={priority} high={high} />
        ) : media?.image ? (
          <img className="ftile__media" src={phoneSrc(media.image, media.w)} alt="" width={media.w} height={media.h} loading={priority ? 'eager' : 'lazy'} fetchPriority={high ? 'high' : undefined} decoding="async" />
        ) : (
          <span className="ftile__shot">
            <span className="card__clip"><PreviewImage item={item} className="card__img" priority={priority} high={high} lazy={!priority} iconSize={24} /></span>
          </span>
        )}
      </a>
      {fresh && <span className="ftile__new">New</span>}
      <div className="ftile__foot">
        <a className="ftile__chip ftile__who" href={item.creator?.url || item.url} target="_blank" rel="noopener noreferrer" title={item.creator ? `By ${who} · ${from}` : `${site} · ${from}`}>
          {item.creator?.avatar ? (
            <img className="ftile__avatar" src={item.creator.avatar} alt="" width={20} height={20} loading="lazy" decoding="async" />
          ) : item.creator ? (
            <span className="ftile__avatar ftile__initial" aria-hidden="true">{who.charAt(0)}</span>
          ) : item.logo ? (
            <img className="ftile__logo" src={item.logo} alt="" width={20} height={20} loading="lazy" decoding="async" />
          ) : (
            <SiteIcon name={site} domain={from} size={20} />
          )}
          <span className="ftile__chip-text">{who}</span>
        </a>
        {item.creator && (
        <a className="ftile__chip ftile__brand" href={item.url} target="_blank" rel="noopener noreferrer" title={`${item.name} · ${from}`} aria-label={`${item.name} on ${from}`} onClick={open}>
          {item.logo ? <img className="ftile__logo" src={item.logo} alt="" width={22} height={22} loading="lazy" decoding="async" /> : <SiteIcon name={item.name} domain={from} size={22} />}
        </a>
        )}
      </div>
    </article>
  );
}

// Most recent first: the newest `added` date, and among the same date the one
// added to the data file later. Oldest is the reverse.
const byDate = (items, sort) => {
  const order = items.map((item, i) => ({ item, i, d: item.added || '' }));
  order.sort((a, b) => (a.d === b.d ? b.i - a.i : a.d < b.d ? 1 : -1));
  if (sort === 'oldest') order.reverse();
  return order.map((o) => o.item);
};

// Placement: each tile first goes into the shortest column, in order. Then, while
// it shortens the longest column (or, at the same length, narrows the gap to the
// shortest), one tile moves to another column or two tiles swap columns. Each column keeps the tiles' order, so
// the newest stay near the top. Returns the tiles' boxes and the grid height.
export function placeTiles(items, width) {
  const cols = columnsFor(width);
  const colW = (width - GAP * (cols - 1)) / cols;
  const hs = items.map((item) => tileHeight(item.media, colW));
  const colOf = new Array(items.length);
  const sum = new Array(cols).fill(0);
  items.forEach((_, i) => {
    let c = 0;
    for (let k = 1; k < cols; k += 1) if (sum[k] < sum[c] - 0.5) c = k;
    colOf[i] = c;
    sum[c] += hs[i] + GAP;
  });
  // Score: the longest column first, then the gap to the shortest.
  const score = (h) => Math.max(...h) * 1e4 + (Math.max(...h) - Math.min(...h));
  for (let guard = 0; guard < 200 && cols > 1; guard += 1) {
    let best = { s: score(sum) - 1, apply: null };
    const tryIt = (next, apply) => {
      const v = score(next);
      if (v < best.s) best = { s: v, apply };
    };
    for (let i = 0; i < items.length; i += 1) {
      const a = colOf[i];
      for (let c = 0; c < cols; c += 1) {
        if (c === a) continue;
        const next = sum.slice();
        next[a] -= hs[i] + GAP;
        next[c] += hs[i] + GAP;
        tryIt(next, () => { colOf[i] = c; });
      }
      for (let j = i + 1; j < items.length; j += 1) {
        const b = colOf[j];
        if (b === a || hs[i] === hs[j]) continue;
        const next = sum.slice();
        next[a] += hs[j] - hs[i];
        next[b] += hs[i] - hs[j];
        tryIt(next, () => { colOf[i] = b; colOf[j] = a; });
      }
    }
    if (!best.apply) break;
    best.apply();
    sum.fill(0);
    colOf.forEach((c, i) => { sum[c] += hs[i] + GAP; });
  }
  const tops = new Array(cols).fill(0);
  const tiles = items.map((item, i) => {
    const c = colOf[i];
    const style = { left: Math.round(c * (colW + GAP)), top: Math.round(tops[c]), width: Math.round(colW), height: hs[i] };
    tops[c] += hs[i] + GAP;
    return { item, style };
  });
  return { tiles, height: Math.max(0, ...tops.map((h) => h - GAP)) };
}

export default function ComponentsGrid({ items }) {
  const { tag, setTag } = useContext(TagFilterContext);
  const [sort, setSort] = useState('recent');
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  const { openMenu, element: menuEl } = useCardMenu();

  const tags = useMemo(() => {
    const map = new Map();
    for (const it of items) for (const t of it.tags || []) { const slug = tagSlug(t); if (!map.has(slug)) map.set(slug, { slug, label: t, n: 0 }); map.get(slug).n += 1; }
    return [...map.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
  }, [items]);
  const selected = useMemo(() => (tag ? tag.split(',').filter(Boolean) : []), [tag]);
  const isOn = (slug) => selected.includes(slug);
  const shown = useMemo(() => {
    const list = !selected.length ? items : items.filter((it) => {
      const slugs = (it.tags || []).map(tagSlug);
      return selected.every((slug) => slugs.includes(slug));
    });
    return byDate(list, sort);
  }, [items, selected, sort]);
  const pick = (slug) => {
    const next = isOn(slug) ? selected.filter((s) => s !== slug) : [...selected, slug];
    setTag(next.length ? next.join(',') : null);
  };
  // With tags chosen, each other tag counts only the tiles still showing, and a tag
  // that would leave nothing is taken out of the list instead of leading to an
  // empty page.
  const choices = useMemo(() => {
    if (!selected.length) return tags.map((t) => ({ id: t.slug, label: t.label, n: t.n, on: false }));
    const left = new Map();
    for (const it of shown) for (const t of it.tags || []) { const slug = tagSlug(t); left.set(slug, (left.get(slug) || 0) + 1); }
    return tags.filter((t) => selected.includes(t.slug) || left.get(t.slug)).map((t) => ({ id: t.slug, label: t.label, n: left.get(t.slug) || 0, on: selected.includes(t.slug) }));
  }, [tags, selected, shown]);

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

  const layout = useMemo(() => (width ? placeTiles(shown, width) : { tiles: [], height: 0 }), [width, shown]);
  const total = items.length;
  const countText = selected.length ? `${shown.length} of ${total} components` : `${total} components`;

  return (
    <div className="bm-layout side-layout">
      <SideList id="cp-side" title="Tags" total={total} allOn={!selected.length} onAll={() => setTag(null)} items={choices} onPick={pick} />
    <div className="components">
      <SideTabs label="Filter by tag" allOn={!selected.length} onAll={() => setTag(null)} items={choices} onPick={pick} />
      <div className="bm-bar">
        <h2 className="tab-head__title">Components</h2>
        <div className="bm-tools">
          <span className="bm-count num tab-head__count" aria-live="polite">{countText}</span>
          <SortMenu sort={sort} onSort={setSort} />
        </div>
      </div>

      <div className="fgrid" ref={ref} style={{ height: layout.height }}>
        {layout.tiles.map(({ item, style }, i) => (
          <Tile key={item.key} item={item} style={style} priority={i < 8} high={i < 8 && fetchHigh(i)} onMenu={(e) => openMenu(e, linkEntries(item), item.name)} />
        ))}
      </div>
      {width > 0 && shown.length === 0 && <p className="content__empty">{selected.length > 1 ? 'No components with all of these tags.' : 'No components with this tag.'}</p>}
      {menuEl}
    </div>
    </div>
  );
}
