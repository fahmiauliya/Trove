import { useEffect, useRef, useState } from 'react';
import { getSlug, githubPreview } from '../lib/references.js';
import SiteIcon from './SiteIcon.jsx';
import { useNearView } from '../lib/nearView.js';

// ------------------------------------------------------------
// Screenshot for one reference. Sources are tried in this order:
//   0. item.sections[0].src (the top capture of a Bookmarks v2 entry)
//   1. item.image (manual override in the data file)
//   2. GitHub's social preview, for github.com/{owner}/{repo} links only
//   3. /previews/<slug>.webp (made by `npm run previews`)
//   4. thum.io screenshot service (backup only, limited free quota)
//   5. nothing -> the placeholder (favicon + domain)
// The step that worked (or that everything failed) is remembered per item,
// so failed URLs are never requested twice.
// ------------------------------------------------------------
const stepCache = new Map(); // item.key -> index of the working source, or -1
// Images that have loaded (or failed) once in this session, by URL. A URL
// seen before renders at full opacity at once: no shimmer, no fade.
const loadedMap = new Map(); // src -> 'loaded' | 'error'
export const imageState = loadedMap; // shared with the Bookmarks tiles' captures

// Warm the cache for a list of items (a folder's bookmarks): fetch and decode
// each one's first source off screen.
export function preloadItems(items) {
  if (typeof Image === 'undefined') return;
  loadManifest();
  const m = manifest || {};
  for (const item of items || []) {
    const c = candidatesFor(item, m)[0];
    if (!c || loadedMap.has(c.src)) continue;
    const img = new Image();
    img.decoding = 'async';
    img.src = c.src;
    const done = () => loadedMap.set(c.src, 'loaded');
    if (img.decode) img.decode().then(done, () => {});
    else img.onload = done;
  }
}

// public/previews/manifest.json: which GitHub images came from a README
// (shown with cover) and which are social cards (shown with contain).
let manifest = null;
let manifestPromise = null;
const manifestWaiters = new Set();
function loadManifest() {
  if (manifest || typeof fetch === 'undefined') return;
  manifestPromise =
    manifestPromise ||
    fetch('/previews/manifest.json')
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}))
      .then((data) => {
        manifest = data;
        for (const fn of manifestWaiters) fn(data);
        manifestWaiters.clear();
      });
}
function useManifest() {
  const [data, setData] = useState(manifest);
  useEffect(() => {
    if (manifest) return undefined;
    loadManifest();
    manifestWaiters.add(setData);
    return () => manifestWaiters.delete(setData);
  }, []);
  return data || {};
}

// Each candidate carries how it should fit the 16:10 box.
function candidatesFor(item, manifest) {
  const slug = getSlug(item.url);
  const local = manifest[slug];
  return [
    item.sections?.[0]?.src && { src: item.sections[0].src, fit: 'cover' },
    item.image && { src: item.image, fit: 'cover' },
    { src: `/previews/${slug}.webp`, fit: local?.source === 'social' ? 'contain' : 'cover' },
    githubPreview(item.url) && { src: githubPreview(item.url), fit: 'contain' },
    { src: `https://image.thum.io/get/width/640/crop/750/${item.url}`, fit: 'cover' },
  ].filter(Boolean);
}

// The gray box shown when there is no image.
export function PreviewPlaceholder({ item, iconSize = 32 }) {
  return (
    <div className="preview-placeholder">
      <SiteIcon name={item.name} domain={item.domain} size={iconSize} />
      <span className="preview-placeholder__domain">{item.domain}</span>
    </div>
  );
}

// `priority`: the first cards of a grid load eagerly, with a high fetch priority
// unless `high` is false;
// the rest are lazy: the <img> is only rendered once the box comes near the
// screen (and keeps loading="lazy"). Until then the box shows the same shimmer
// as a loading image. The box keeps its size whatever happens inside it.
export default function PreviewImage({ item, className = '', lazy = true, priority = false, high = priority, iconSize = 32 }) {
  const manifest = useManifest();
  const candidates = candidatesFor(item, manifest);
  const [step, setStep] = useState(() => stepCache.get(item.key) ?? 0);
  const current = step >= 0 && step < candidates.length ? candidates[step] : null;
  const seen = Boolean(current) && loadedMap.get(current.src) === 'loaded';
  const [loaded, setLoaded] = useState(seen);
  const instant = useRef(seen); // seen before: no fade on this mount
  const box = useRef(null);
  const near = useNearView(box, lazy && !priority && !seen);
  useEffect(() => {
    const ok = Boolean(current) && loadedMap.get(current.src) === 'loaded';
    setLoaded(ok);
  }, [current?.src]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!current) return <PreviewPlaceholder item={item} iconSize={iconSize} />;
  const { src, fit } = current;

  // First load: shimmer in the fixed box, then the image fades in once it is
  // decoded, so it never paints half-way.
  return (
    <span ref={box} className={`shot shot--${fit}${loaded ? ' is-loaded' : ''}${instant.current ? ' is-instant' : ''}`}>
      {near && <img
        key={src}
        className={className}
        src={src}
        alt=""
        width={640}
        height={400}
        loading={priority || !lazy ? 'eager' : 'lazy'}
        fetchPriority={priority && high ? 'high' : undefined}
        decoding="async"
        onLoad={(e) => {
          const img = e.currentTarget;
          const done = () => {
            loadedMap.set(src, 'loaded');
            stepCache.set(item.key, step);
            setLoaded(true);
          };
          if (img.decode) img.decode().then(done, done);
          else done();
        }}
        onError={() => {
          loadedMap.set(src, 'error');
          const next = step + 1 < candidates.length ? step + 1 : -1;
          stepCache.set(item.key, next);
          setStep(next);
        }}
      />}
    </span>
  );
}
