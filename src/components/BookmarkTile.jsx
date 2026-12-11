import { useEffect, useRef, useState } from 'react';
import { imageState } from './PreviewImage.jsx';
import { useLongPress } from './CardMenu.jsx';
import { ImgIcon } from './BookmarkIcons.jsx';
import { V2ArrowUpRight } from './V2Icons.jsx';
import { Skeleton } from '@/components/ui/skeleton';
import { getSlug } from '../lib/references.js';
import { addRecent } from '../lib/search.js';
import { bookmarkPath, openBookmark } from '../lib/bookmarkRoute.js';
import { pageTypeOf, typeLabel } from '../lib/bookmarkFilters.js';
import { dataEdge, edgeColour, pictureLayouts, sideRoom, zoomFor } from '../lib/bookmarkPicture.js';
import { useNearView } from '../lib/nearView.js';
import { fetchHigh, phoneSrc } from '../lib/phoneImage.js';

// One bookmark as a card (Bookmarks v2 home, Figma "Bookmark tile").
//
// The picture fills the card (16px corners) and shows the page from its top, or,
// when it is a one-screen picture that would cover too little of it, zoomed gently
// from the top (at most 1.5x, centred; see lib/bookmarkPicture.js). On it: the site's
// name in a white pill at the top left (the link to the bookmark's page, stretched
// over the whole card) and its page type in a smaller pill at the bottom left.
//
// The name link is stretched over the whole card, so it has no title: a native
// tooltip would open over the card wherever the pointer rests.
//
// Hover (or keyboard focus): the picture darkens from the middle, "See details"
// shows in the centre and a Visit site button at the top right opens the site in a
// new tab. Right click (long press on phones) opens Copy link / Download / Open.

// Download the best picture that exists (the tall one, else the older ones).
export async function downloadImage(item) {
  const srcs = pictureLayouts(item).map((l) => l.srcs[0]);
  for (const src of srcs) {
    try {
      const res = await fetch(src);
      if (!res.ok) continue;
      const blob = await res.blob();
      if (!blob.type.startsWith('image/')) continue;
      const ext = (blob.type.split('/')[1] || 'webp').replace('jpeg', 'jpg');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${getSlug(item.url)}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      return;
    } catch {
      /* try the next one */
    }
  }
  if (srcs[0]) window.open(srcs[0], '_blank', 'noopener,noreferrer');
}

export const copyLink = (item) => navigator.clipboard?.writeText(item.url).catch(() => {});

// The zoom of each loaded picture (1 for most; see zoomFor), by src.
const zooms = new Map();

// The 2:3 picture. A Skeleton (animate-pulse) while the first picture loads, then
// a 220ms fade; a picture seen before paints at once. Pictures sit at the top at
// full width; below a short one the card takes the page's bottom-edge colour. A
// lone picture that covers less than 2/3 of the card is zoomed by at most 1.5x,
// centred, its top at the top and the edge colour below (zoomFor). If the first picture of a
// layout fails, the next layout is tried; when none is left: an image icon, the
// domain set large and "Preview not available", in the same box. A picture that is
// not eager is only requested once its card comes near the screen (lib/nearView.js);
// until then the card shows the same Skeleton as while loading. A tall picture
// offers phones its smaller copy (lib/phoneImage.js).
function Picture({ item, eager = false, high = eager }) {
  const layouts = pictureLayouts(item);
  const firstOk = () => {
    const k = layouts.findIndex((l) => imageState.get(l.srcs[0]) !== 'error');
    return k < 0 ? layouts.length : k;
  };
  const [step, setStep] = useState(firstOk);
  const layout = layouts[step];
  const first = layout?.srcs[0];
  const [loaded, setLoaded] = useState(() => Boolean(first) && imageState.get(first) === 'loaded');
  const instant = useRef(loaded);
  const [broken, setBroken] = useState(() => new Set());
  const [sampled, setSampled] = useState(null);
  const edge = dataEdge(item) || sampled;
  const shown = layout?.srcs.filter((src) => !broken.has(src)) || [];
  const last = shown.at(-1);
  const zoom = shown.length === 1 ? zooms.get(shown[0]) || 1 : 1;
  const [, setMeasured] = useState(0);
  const box = useRef(null);
  const near = useNearView(box, !eager && !loaded);

  useEffect(() => {
    setLoaded(Boolean(first) && imageState.get(first) === 'loaded');
  }, [first]);

  if (!layout) {
    return (
      <div className="bm__top bm-pic is-missing" role="img" aria-label={`Preview of ${item.domain} not available`}>
        <ImgIcon width={20} height={20} />
        <span className="bm-pic__domain">{item.domain}</span>
        <span className="bm-pic__note">Preview not available</span>
      </div>
    );
  }

  const onLoad = (src, k) => (e) => {
    const img = e.currentTarget;
    if (!zooms.has(src) && img.naturalWidth) {
      const { naturalWidth: w, naturalHeight: h } = img;
      zooms.set(src, zoomFor(w, h, zoomFor(w, h, 0.5) > 1 ? sideRoom(img) : null));
      setMeasured((n) => n + 1);
    }
    if (src === last && !dataEdge(item)) setSampled(edgeColour(img));
    if (k !== 0) return;
    const done = () => {
      imageState.set(src, 'loaded');
      setLoaded(true);
    };
    if (img.decode) img.decode().then(done, done);
    else done();
  };
  const onError = (src, k) => () => {
    imageState.set(src, 'error');
    if (k === 0) {
      instant.current = false;
      setStep((s) => s + 1);
    } else setBroken((b) => new Set(b).add(src));
  };

  return (
    <div ref={box} className={`bm__top bm-pic bm-pic--${layout.kind}${zoom > 1 ? ' is-zoom' : ''}${loaded ? ' is-loaded' : ''}${instant.current ? ' is-instant' : ''}`}>
      {!loaded && <Skeleton className="bm-pic__skel" aria-hidden="true" />}
      <div className="bm-pic__frame" style={{ backgroundColor: edge || undefined, '--pic-zoom': zoom > 1 ? zoom.toFixed(4) : undefined }}>
        {near && shown.map((src, k) => (
          <img
            key={src}
            src={layout.kind === 'tall' ? phoneSrc(src, 960) : src}
            alt=""
            width={layout.kind === 'tall' ? 960 : 720}
            height={layout.kind === 'tall' ? 1440 : 450}
            loading={eager ? 'eager' : 'lazy'}
            fetchPriority={eager && high && k === 0 ? 'high' : undefined}
            decoding="async"
            onLoad={onLoad(src, k)}
            onError={onError(src, k)}
          />
        ))}
      </div>
    </div>
  );
}

export default function BookmarkTile({ item, index = 0, where = null, onSheet, onMenu }) {
  const ref = useRef(null);
  const eager = index < 6;
  const type = typeLabel(pageTypeOf(item));
  const press = useLongPress(() => onSheet?.(item));

  return (
    <article ref={ref} className="bm" data-key={item.key} onContextMenu={onMenu ? (e) => onMenu(e, item) : undefined} {...press}>
      <Picture item={item} eager={eager} high={fetchHigh(index)} />
      <span className="bm__shade" aria-hidden="true" />
      <span className="bm__see" aria-hidden="true">
        See details
      </span>

      <a
        className="bm__name bm-label"
        href={bookmarkPath(item.id)}
        onClick={(e) => {
          addRecent(`item:${item.key}`);
          // A plain click opens the bookmark's page here; ⌘/Ctrl or middle click a new tab.
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          openBookmark(item);
        }}
      >
        <span className="bm__name-text">{item.name}</span>
        <span className="visually-hidden">, see details</span>
      </a>

      <span className="bm__tags">
        <span className="bm-tag">{type}</span>
        {where && <span className="bm-tag bm__where">{where}</span>}
      </span>

      <a className="bm__visit bm-label" href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`Visit ${item.name} (opens in a new tab)`} title="Visit site" onClick={() => addRecent(`item:${item.key}`)}>
        <V2ArrowUpRight />
      </a>
    </article>
  );
}
