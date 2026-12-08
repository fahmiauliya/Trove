// Smaller pictures for phones. Every WebP in public/previews, public/open-source,
// public/components and public/whats-new also exists PHONE_W px wide at /sm/<same path> (made at build
// time, and on request by the dev server: scripts/lib/phone-images.mjs).
//
// phoneSrc picks the file once, when the picture renders, the way a browser picks
// from a srcset: on a phone (640px wide or less) the smaller copy when the screen's
// density is at most the geometric mean of the two files' densities at the shown
// width, so a 2x phone gets it and a 3x phone keeps the full file. Wider screens
// always load the full file. It is not a srcset on purpose: with one, the browser
// reports the picture's natural size divided by its density, and the Bookmarks
// cards measure their pictures (zoom, edge colour) by that size.
export const PHONE_W = 720;
export const PHONE_DIRS = ['previews', 'open-source', 'components', 'whats-new'];
const isPhone = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(max-width: 640px)').matches);
const LOCAL = new RegExp(`^/(${PHONE_DIRS.join('|')})/[^/]+\\.webp$`);

// The file to load for `src`, a picture `w` px wide shown `shown` CSS px wide on
// phones (by default the screen's width less the 16px gutters).
export function phoneSrc(src, w, shown) {
  if (typeof window === 'undefined' || typeof src !== 'string' || !LOCAL.test(src) || !(w > PHONE_W)) return src;
  if (!isPhone()) return src;
  const css = shown || window.innerWidth - 32;
  const dpr = window.devicePixelRatio || 1;
  return css > 0 && dpr <= Math.sqrt((PHONE_W / css) * (w / css)) ? `/sm${src}` : src;
}

// Phones show one card per row, so of a grid's eager first cards only the first is
// on the first screen: only it asks for a high fetch priority there, and the rest
// stay eager at the normal priority instead of competing with it. Elsewhere every
// eager card does, as before.
export const fetchHigh = (index) => index === 0 || !isPhone();
