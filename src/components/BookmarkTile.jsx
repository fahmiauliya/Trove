import { useEffect, useRef, useState } from 'react';
import PreviewImage, { imageState } from './PreviewImage.jsx';
import { useLongPress } from './CardMenu.jsx';
import { CheckIcon16, DownloadIcon, ImgIcon, LinkIcon, MoreIcon, OpenIcon, SaveIcon, SavedIcon } from './BookmarkIcons.jsx';
import { getSlug, tagSlug } from '../lib/references.js';
import { addRecent } from '../lib/search.js';
import { pageTypeOf, typeLabel } from '../lib/bookmarkFilters.js';
import { FLAGS } from '../lib/flags.js';
import { toggleSaved, useSaved } from '../lib/saved.js';

// One bookmark as a grey tile (Bookmarks v2).
//
// A bookmark with sections (top capture plus two sections, saved by the extension)
// shows the top full width and the two sections side by side under it. An older
// bookmark with one picture keeps the centred single-picture tile. Then the name
// (the link, stretched over the tile) and the page type.
//
// Desktop: hover or keyboard focus shows a glass group in the top capture's
// corners (Save behind a flag, Copy, Download, and Open in a disc). The group never
// hides under the floating nav: see placeActs. Phones: no tags on the tile and a ⋯
// button (or a long press) that opens the action sheet.

// The nav floats 12px from the top and is 36px tall; the group keeps 8px below it.
const NAV_CLEAR = 56;
const GROUP_H = 32;

// Put the action group in the top picture's corners, and slide it down while the
// tile's top is under the nav: its top is max(8px, 56px − the media's top in the
// window), never past the media's bottom minus 48px.
export function placeActs(tile) {
  const acts = tile?.querySelector('.bm__acts');
  const top = tile?.querySelector('.bm__top');
  const media = tile?.querySelector('.bm__media');
  if (!acts || !top || !media) return;
  const t = tile.getBoundingClientRect();
  const s = top.getBoundingClientRect();
  // A single-picture tile's media is the centred picture itself.
  const m = tile.classList.contains('bm--single') ? s : media.getBoundingClientRect();
  // While the tile is still rising in, its 8px offset is not where it will rest.
  const rising = parseFloat(getComputedStyle(tile).translate.split(' ')[1]) || 0;
  const y = Math.max(8, Math.min(NAV_CLEAR - (m.top - rising), m.height - GROUP_H - 16));
  acts.style.top = `${Math.round(m.top - t.top + y)}px`;
  acts.style.left = `${Math.round(s.left - t.left + 8)}px`;
  acts.style.width = `${Math.round(s.width - 16)}px`;
}

// The full-size top picture, for Download.
export const topImageSrc = (item) => item.sections?.[0]?.src || item.image || `/previews/${getSlug(item.url)}.webp`;

export async function downloadImage(item) {
  const src = topImageSrc(item);
  try {
    const res = await fetch(src);
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    const ext = (blob.type.split('/')[1] || 'webp').replace('jpeg', 'jpg');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${getSlug(item.url)}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } catch {
    window.open(src, '_blank', 'noopener,noreferrer');
  }
}

export const copyLink = (item) => navigator.clipboard?.writeText(item.url).catch(() => {});

// One capture (top or section) in its fixed 16:10 (or 16:9) box: a shimmer while
// it loads, then a 220ms fade; a picture seen before paints at once. A missing or
// failed one keeps its box and shows an icon (and the domain, for the top).
function Capture({ src, item, top = false, eager = false, className = '' }) {
  const [state, setState] = useState(() => (src ? imageState.get(src) || 'loading' : 'error'));
  const instant = useRef(state === 'loaded');
  useEffect(() => {
    setState(src ? imageState.get(src) || 'loading' : 'error');
  }, [src]);
  if (state === 'error') {
    return (
      <span className={`bm-shot is-missing ${className}`} role="img" aria-label={top ? `Screenshot of ${item.domain} not available` : 'Section not available'}>
        <ImgIcon width={16} height={16} />
        {top && <span className="bm-shot__domain">{item.domain}</span>}
      </span>
    );
  }
  return (
    <span className={`bm-shot ${className}${state === 'loaded' ? ' is-loaded' : ''}${instant.current ? ' is-instant' : ''}`}>
      <img
        src={src}
        alt=""
        width={720}
        height={450}
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager && top ? 'high' : undefined}
        decoding="async"
        onLoad={(e) => {
          const done = () => {
            imageState.set(src, 'loaded');
            setState('loaded');
          };
          if (e.currentTarget.decode) e.currentTarget.decode().then(done, done);
          else done();
        }}
        onError={() => {
          imageState.set(src, 'error');
          setState('error');
        }}
      />
    </span>
  );
}

export default function BookmarkTile({ item, index = 0, fresh = false, where = null, activeTags = [], onToggleTag, onMoreTags, onSheet, onMenu }) {
  const ref = useRef(null);
  const sections = Array.isArray(item.sections) ? item.sections : [];
  const multi = sections.length > 1;
  const eager = index < 8;
  const tags = item.tags || [];
  const shown = tags.slice(0, 3);
  const rest = tags.slice(3);
  const type = typeLabel(pageTypeOf(item));
  const saved = useSaved();
  const isSaved = saved.has(item.key);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef(null);
  useEffect(() => () => clearTimeout(copyTimer.current), []);
  const press = useLongPress(() => onSheet?.(item));

  const copy = () => {
    copyLink(item);
    setCopied(true);
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 2500);
  };
  const place = () => placeActs(ref.current);

  return (
    <article
      ref={ref}
      className={`bm${multi ? '' : ' bm--single'}`}
      data-key={item.key}
      onPointerEnter={place}
      onFocus={place}
      onAnimationEnd={place}
      onContextMenu={onMenu ? (e) => onMenu(e, item) : undefined}
      {...press}
    >
      <div className="bm__head">
        <div className="bm__tags">
          {shown.map((tag) => {
            const slug = tagSlug(tag);
            const on = activeTags.includes(slug);
            return (
              <button key={tag} type="button" className="bm-tag" aria-pressed={on} onClick={() => onToggleTag?.(slug)} title={on ? 'Remove this filter' : `Show only "${tag}"`}>
                {tag}
              </button>
            );
          })}
          {rest.length > 0 && (
            <button type="button" className="bm-tag bm-tag--more" aria-label={`${rest.length} more tags: ${rest.join(', ')}`} title={rest.join(', ')} onClick={(e) => onMoreTags?.(e, rest)}>
              +{rest.length}
            </button>
          )}
        </div>
        {fresh && <span className="card__new">New</span>}
      </div>

      <div className="bm__media">
        {multi ? (
          <>
            <Capture src={sections[0]?.src} item={item} top eager={eager} className="bm__top" />
            <span className="bm__secs">
              <Capture src={sections[1]?.src} item={item} eager={eager} />
              <Capture src={sections[2]?.src} item={item} eager={eager} />
            </span>
          </>
        ) : (
          <span className="bm-shot bm__top bm-shot--legacy">
            <PreviewImage item={item} className="bm__img" priority={eager} lazy={!eager} iconSize={24} />
          </span>
        )}
      </div>

      <div className="bm__foot">
        <div className="bm__text">
          <a className="bm__name" href={item.url} target="_blank" rel="noopener noreferrer" title={item.name} onClick={() => addRecent(`item:${item.key}`)}>
            {item.name}
          </a>
          <span className="bm__meta">
            <span>{type}</span>
            {where && <span className="bm__where">{where}</span>}
          </span>
        </div>
        <button type="button" className="bm__more" aria-label={`Actions for ${item.name}`} aria-haspopup="dialog" onClick={() => onSheet?.(item)}>
          <MoreIcon />
        </button>
      </div>

      <div className="bm__acts">
        <span className="bm__group glass">
          {FLAGS.save && (
            <button type="button" className="bm-act" aria-pressed={isSaved} onClick={() => toggleSaved(item.key)}>
              {isSaved ? <SavedIcon /> : <SaveIcon />}
              <span>{isSaved ? 'Saved' : 'Save'}</span>
            </button>
          )}
          <button type="button" className={`bm-act${copied ? ' is-done' : ''}`} onClick={copy} aria-label={copied ? 'Link copied' : `Copy link to ${item.name}`}>
            {copied ? <CheckIcon16 /> : <LinkIcon />}
            <span className="bm-act__label" aria-hidden="true">
              <span>Copy</span>
              <span>Copied</span>
            </span>
          </button>
          <button type="button" className="bm-act bm-act--icon" aria-label="Download image" onClick={() => downloadImage(item)}>
            <DownloadIcon />
            <span className="bm-tip" aria-hidden="true">
              Download image
            </span>
          </button>
        </span>
        <a className="bm__open glass" href={item.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${item.name} in a new tab`} onClick={() => addRecent(`item:${item.key}`)}>
          <OpenIcon />
        </a>
      </div>
    </article>
  );
}
