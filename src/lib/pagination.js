// Page numbers under the Bookmarks grid (Figma "Pagination": 32 bookmarks per page by default).
//
// The page lives in the URL as ?page=N (left out on page 1). A filter, sort or
// folder change goes back to page 1.

export const PER_PAGE = 32;

export const pageCount = (n, per = PER_PAGE) => Math.max(1, Math.ceil(n / per));

// Clamp a page number to 1..total.
export const clampPage = (page, total) => Math.min(Math.max(1, Math.floor(Number(page) || 1)), Math.max(1, total));

// The buttons to show: numbers and '…'. Page 1 of 8 gives 1 2 3 … 8, page 8 gives
// 1 … 6 7 8, page 5 gives 1 … 4 5 6 … 8. Up to 5 pages: every number. A gap of one
// page shows that page instead of '…'.
export function pageList(current, total) {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
  let around;
  if (current <= 2) around = [1, 2, 3];
  else if (current >= total - 1) around = [total - 2, total - 1, total];
  else around = [current - 1, current, current + 1];
  const nums = [...new Set([1, ...around, total])].sort((a, b) => a - b);
  const out = [];
  nums.forEach((n, i) => {
    const prev = nums[i - 1];
    if (prev !== undefined && n - prev === 2) out.push(prev + 1);
    else if (prev !== undefined && n - prev > 2) out.push('…');
    out.push(n);
  });
  return out;
}

export function readPage(search) {
  const n = Number(new URLSearchParams(search).get('page'));
  return Number.isInteger(n) && n > 1 ? n : 1;
}

export function writePage(href, page) {
  const url = new URL(href);
  if (page > 1) url.searchParams.set('page', String(page));
  else url.searchParams.delete('page');
  return url.toString().replace(/%2C/g, ',');
}

// The slice of `items` on `page`.
export const pageItems = (items, page, per = PER_PAGE) => items.slice((page - 1) * per, page * per);

// How many bookmarks a page shows: 32 (default), 48 or 64, picked in the footer
// (Figma "Per page"). It lives in the URL as ?per=48 (left out at 32) and is
// remembered in localStorage, so the next visit keeps it.
export const PER_PAGE_OPTIONS = [32, 48, 64];
const PER_KEY = 'trove:per-page';
export const PER_EVENT = 'trove:per-page';

export const validPer = (n) => (PER_PAGE_OPTIONS.includes(Number(n)) ? Number(n) : null);

export function readPer(search) {
  const fromUrl = validPer(new URLSearchParams(search).get('per'));
  if (fromUrl) return fromUrl;
  try {
    return validPer(localStorage.getItem(PER_KEY)) || PER_PAGE;
  } catch {
    return PER_PAGE;
  }
}

export function writePer(href, per) {
  const url = new URL(href);
  if (per !== PER_PAGE) url.searchParams.set('per', String(per));
  else url.searchParams.delete('per');
  return url.toString().replace(/%2C/g, ',');
}

// Pick a page size: remember it, put it in the address and tell the list.
export function setPer(per) {
  const n = validPer(per) || PER_PAGE;
  try {
    localStorage.setItem(PER_KEY, String(n));
  } catch {
    /* private mode: the address still carries it */
  }
  const next = writePer(window.location.href, n);
  if (next !== window.location.href) window.history.replaceState(window.history.state, '', next);
  window.dispatchEvent(new CustomEvent(PER_EVENT, { detail: n }));
}
