// Guesses a Bookmarks v2 page type for an older bookmark from its address, its tags,
// and what the page says about itself (title, meta description, og:site_name, first
// h1 and the header and nav links, read by scripts/backfill-tall.mjs while it takes
// the tall picture). Every guess the backfill writes is marked `typeGuessed: true`
// so the owner can review or undo it.
//
// It returns { type, reason }. `type` is one of the page types in
// src/lib/bookmarkFilters.js, or 'other' when unsure (the backfill then leaves the
// bookmark untyped, which the site shows as Other).
//
// The order of the checks:
//   1. The path, with the extension's rules (guessPageType in extension/lib/core.js):
//      /pricing, /blog/…, /careers, /about, /work, /shop… plus a few other languages.
//      A product or feature page (/product/…, /features/…, /solutions/…) is Landing
//      when the page has a product's header (Pricing, Log in, Book a demo…), and a
//      Product page only on a shop. Any other deep page stays Other: help centres,
//      event pages, resource lists.
//   2. A homepage (no path, or only a language code like /en):
//      - a page that did not load (no details, or "Access Denied"): the old address
//        and tag rules only, so it can stay Other;
//      - an app host (app.…) is the product itself, not a page about it: Other;
//      - shop or store in the host: Ecommerce; a magazine or journal: Blog;
//      - a studio, agency or personal site: Portfolio. Signs: tags Studio, Agency,
//        Personal or Portfolio; "studio" or a .design / .studio domain; studio,
//        agency, portfolio, designer, developer, "selected work" in the title,
//        description or h1 (strong in the title or h1, where the site names
//        itself); Work / Projects in the nav with no product header;
//      - a company or product homepage: Landing. Signs: product tags, a .ai/.dev/.io…
//        domain, product words (platform, software, API, AI, app…) in the page's own
//        words, a product header (Pricing, Log in, Get started, Book a demo, Download,
//        Connect wallet…). Once the page loaded, any other company homepage is
//        Landing too: the owner treats a company's home page as a landing page;
//      - a studio sign and a product sign together: the stronger wins (a tag or a
//        product header beats a word in the title, two header links beat a tag);
//        a tie is Other.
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

const STUDIO_TEXT = /\b(portfolio|design studio|creative studio|studio|agency|designer|developer|art director|creative director|freelance|selected works?)\b/i;
const PRODUCT_TEXT = /\b(platform|software|api|sdk|saas|for teams|infrastructure|app|apps|ai|agents?|library|engine|protocol|tool|tools|startup|technology|company)\b/i;
// A product's header: the links a company puts at the top for buyers and users.
const PRODUCT_NAV = /^(pricing|plans|log ?in|sign ?in|sign ?up|get started|start for free|try (it )?(for )?free|book a (call|demo)|request a demo|talk to (sales|us|a human)|contact sales|download( \w+)?|connect wallet|docs|documentation|customers|enterprise)$/i;
const WORK_NAV = /^(work|works|projects|selected work|index|archive)$/i;
const MAGAZINE = /\b(magazine|journal|zine)\b/i;
const FEATURE_PATH = /^(product|products|features?|solutions?|platform|use-cases?)$/;
const DEAD = /access denied|forbidden|not found|just a moment|attention required/i;

const words = (s) => (s || '').replace(/\s+/g, ' ').trim();
const navLabels = (nav) => (nav || []).map((t) => words(t).replace(/\s*→$/, '')).filter(Boolean);

export function guessType({ url, tags = [], title = '', description = '', h1 = '', siteName = '', nav = [] } = {}) {
  const p = parts(url);
  if (!p) return { type: 'other', reason: 'not a valid address' };
  const { host, segs } = p;
  const loaded = Boolean(title || description || h1) && !DEAD.test(`${title} ${h1}`);
  const labels = navLabels(nav);
  const header = labels.find((t) => PRODUCT_NAV.test(t));

  if (segs.length) {
    const byPath = guessPageType(url);
    // The extension calls any /product/… page a Product page (a shop's item). On a
    // software site /product/<feature> is a feature landing page, which we can't tell
    // apart from a shop item by the address alone, so only trust it on a shop host.
    if (byPath === 'product-page' && /shop|store/.test(host)) return { type: 'product-page', reason: `path /${segs.join('/')}` };
    if (FEATURE_PATH.test(segs[0])) {
      return loaded && header ? { type: 'landing', reason: `product feature page, nav "${header}"` } : { type: 'other', reason: 'product feature page (unsure)' };
    }
    if (byPath !== 'other' && byPath !== 'landing') return { type: byPath, reason: `path /${segs[0]}` };
    for (const [re, type] of EXTRA_PATHS) if (re.test(segs[0])) return { type, reason: `path /${segs[0]}` };
    if (byPath === 'other') return { type: 'other', reason: `path /${segs.join('/')} not recognised` };
  }

  // A homepage.
  if (/^app\./.test(host)) return { type: 'other', reason: 'an app, not a page about it' };
  if (host.split(/[.-]/).some((w) => w === 'shop' || w === 'store')) return { type: 'ecommerce', reason: 'shop or store in the host' };

  const text = words(`${title} ${description} ${h1} ${siteName}`);
  if (loaded && MAGAZINE.test(`${title} ${siteName}`)) return { type: 'blog', reason: `homepage, "${`${title} ${siteName}`.match(MAGAZINE)[0]}" in the title` };

  // Strong signs (a tag, a product header) count 2, weak ones (a domain, a word) 1;
  // two or more product links in the header count 3.
  const tagList = (tags || []).map(String);
  const studio = [];
  const product = [];
  const st = tagList.find((t) => STUDIO_TAGS.test(t));
  if (st) studio.push([2, `tag ${st}`]);
  if (/studio/.test(host)) studio.push([1, 'studio in the host']);
  if (STUDIO_TLD.test(host)) studio.push([1, `.${host.split('.').pop()} domain`]);
  const sw = (loaded ? text : title).match(loaded ? STUDIO_TEXT : STUDIO_TITLE);
  // The site calling itself a studio in its title or h1 is a strong sign.
  const own = loaded && words(`${title} ${h1}`).match(STUDIO_TEXT);
  if (own) studio.push([2, `"${own[0]}" in the title`]);
  else if (sw) studio.push([1, `"${sw[0]}" in the page`]);
  const work = labels.find((t) => WORK_NAV.test(t));
  if (loaded && work && !header) studio.push([1, `nav "${work}"`]);

  const pt = tagList.find((t) => PRODUCT_TAGS.test(t));
  if (pt) product.push([2, `tag ${pt}`]);
  if (PRODUCT_TLD.test(host)) product.push([1, `.${host.split('.').pop()} domain`]);
  const pw = (loaded ? text : title).match(loaded ? PRODUCT_TEXT : PRODUCT_TITLE);
  if (pw) product.push([1, `"${pw[0]}" in the page`]);
  const headers = labels.filter((t) => PRODUCT_NAV.test(t));
  if (loaded && header) product.push([headers.length > 1 ? 3 : 2, `nav "${[...new Set(headers)].slice(0, 2).join('", "')}"`]);

  const score = (list) => list.reduce((n, [w]) => n + w, 0);
  const why = (list) => list.map(([, r]) => r).join(', ');
  const s1 = score(studio);
  const p1 = score(product);
  if (s1 && p1) {
    if (s1 > p1) return { type: 'portfolio', reason: `homepage, ${why(studio)} (over ${why(product)})` };
    if (p1 > s1) return { type: 'landing', reason: `product homepage, ${why(product)} (over ${why(studio)})` };
    return { type: 'other', reason: `homepage, both studio (${why(studio)}) and product (${why(product)}) signs` };
  }
  if (s1) return { type: 'portfolio', reason: `homepage, ${why(studio)}` };
  if (p1) return { type: 'landing', reason: `product homepage, ${why(product)}` };
  if (loaded) return { type: 'landing', reason: 'company homepage' };
  return { type: 'other', reason: 'homepage with no studio or product sign' };
}
