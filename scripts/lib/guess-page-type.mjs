// Guesses a Bookmarks v2 page type for an older bookmark from what is cheap to know:
// its address, and its tags and page title when given. Used once by
// scripts/backfill-sections.mjs; every guess it writes is marked `typeGuessed: true`
// so the owner can review or undo it.
//
// It returns { type, reason }. `type` is one of the page types in
// src/lib/bookmarkFilters.js, or 'other' when unsure (the backfill then leaves the
// bookmark untyped, which the site shows as Other).
//
// The order of the checks:
//   1. The path, with the extension's rules (guessPageType in extension/lib/core.js):
//      /pricing, /blog/…, /careers, /about, /work, /shop… A path the rules don't
//      know stays Other: a deep page we can't place is not a landing page.
//   2. A homepage (no path, or only a language code like /en):
//      - an app host (app.…) is the product itself, not a page about it: Other;
//      - shop or store in the host: Ecommerce;
//      - a studio, agency or personal site (tags Studio, Agency, Personal or
//        Portfolio; "studio" or a .design / .studio domain; "portfolio" or "studio"
//        in the title): Portfolio. A domain that is just the name is not a sign on
//        its own: function-health and browser-use are products;
//      - a product (tags like Product, Agent, Data, Software, Finance…; a .ai, .dev,
//        .io, .app, .so or .tech domain; "platform", "API", "software" in the title): Landing;
//      - both a studio and a product sign (Oryzo, Euveka), or neither: Other.
import { guessPageType } from '../../extension/lib/core.js';

const STUDIO_TAGS = /^(studio|agency|personal|portfolio)$/i;
const PRODUCT_TAGS =
  /^(product|agent|data|software|finance|crypto|trade|trading|infrastructure|security|enterprise|tech|commerce|issue tracking|to-do|paycheck|network|saas|ai)$/i;
const PRODUCT_TLD = /\.(ai|dev|io|app|so|tech)$/i;
const STUDIO_TLD = /\.(design|studio|agency)$/i;
const STUDIO_TITLE = /\b(portfolio|design studio|creative studio|studio|agency)\b/i;
const PRODUCT_TITLE = /\b(platform|software|api|sdk|saas|for teams|infrastructure)\b/i;
// Paths the extension's rules don't cover, in other languages or wordings.
const EXTRA_PATHS = [
  [/^(projets|projekte|proyectos|progetti|works|selected-work)$/, 'portfolio'],
  [/^(a-propos|uber-uns|ueber-uns|chi-siamo|nosotros)$/, 'about'],
  [/^(tarifs|preise|precios)$/, 'pricing'],
];

function parts(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const segs = u.pathname.toLowerCase().split('/').filter(Boolean);
    if (segs.length && /^[a-z]{2}(-[a-z]{2})?$/.test(segs[0])) segs.shift();
    return { host, segs };
  } catch {
    return null;
  }
}

export function guessType({ url, tags = [], title = '' } = {}) {
  const p = parts(url);
  if (!p) return { type: 'other', reason: 'not a valid address' };
  const { host, segs } = p;

  if (segs.length) {
    const byPath = guessPageType(url);
    // The extension calls any /product/… page a Product page (a shop's item). On a
    // software site /product/<feature> is a feature landing page, which we can't tell
    // apart from a shop item by the address alone, so only trust it on a shop host.
    if (byPath === 'product-page') return /shop|store/.test(host) ? { type: 'product-page', reason: `path /${segs.join('/')}` } : { type: 'other', reason: 'product feature page (unsure)' };
    if (byPath !== 'other' && byPath !== 'landing') return { type: byPath, reason: `path /${segs[0]}` };
    for (const [re, type] of EXTRA_PATHS) if (re.test(segs[0])) return { type, reason: `path /${segs[0]}` };
    if (byPath === 'other') return { type: 'other', reason: `path /${segs.join('/')} not recognised` };
  }

  // A homepage.
  if (/^app\./.test(host)) return { type: 'other', reason: 'an app, not a page about it' };
  if (host.split(/[.-]/).some((w) => w === 'shop' || w === 'store')) return { type: 'ecommerce', reason: 'shop or store in the host' };

  const tagList = (tags || []).map(String);
  const studio = [];
  const product = [];
  const st = tagList.find((t) => STUDIO_TAGS.test(t));
  if (st) studio.push(`tag ${st}`);
  if (/studio/.test(host)) studio.push('studio in the host');
  if (STUDIO_TLD.test(host)) studio.push(`.${host.split('.').pop()} domain`);
  if (title && STUDIO_TITLE.test(title)) studio.push(`title "${title.match(STUDIO_TITLE)[0]}"`);

  const pt = tagList.find((t) => PRODUCT_TAGS.test(t));
  if (pt) product.push(`tag ${pt}`);
  if (PRODUCT_TLD.test(host)) product.push(`.${host.split('.').pop()} domain`);
  if (title && PRODUCT_TITLE.test(title)) product.push(`title "${title.match(PRODUCT_TITLE)[0]}"`);

  if (studio.length && product.length) {
    // A studio tag outweighs a product-ish domain or title (forai.design is a studio
    // even with "AI" around), but a studio sign against a Product tag is a real conflict.
    const hardProduct = product.some((r) => r.startsWith('tag '));
    const hardStudio = studio.some((r) => r.startsWith('tag '));
    if (hardStudio && !hardProduct) return { type: 'portfolio', reason: `homepage, ${studio.join(', ')}` };
    if (hardProduct && !hardStudio) return { type: 'landing', reason: `product homepage, ${product.join(', ')}` };
    return { type: 'other', reason: `homepage, both studio (${studio.join(', ')}) and product (${product.join(', ')}) signs` };
  }
  if (studio.length) return { type: 'portfolio', reason: `homepage, ${studio.join(', ')}` };
  if (product.length) return { type: 'landing', reason: `product homepage, ${product.join(', ')}` };
  return { type: 'other', reason: 'homepage with no studio or product sign' };
}
