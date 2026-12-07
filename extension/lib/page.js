// Functions that run inside the page being captured: through
// chrome.scripting.executeScript in the popup, and page.evaluate in
// scripts/backfill-sections.mjs. Only a function's source is sent to the page, so
// each one is self-contained: no imports and no outside variables.

// Hides cookie and consent banners with CSS before a capture, so they never end up
// in a preview. Nothing is clicked: no consent is given or refused. Two passes:
//   1. A style sheet that hides the common consent tools by their ids and classes
//      (OneTrust, Cookiebot, Didomi, Usercentrics, Osano, iubenda, Termly, CookieYes,
//      Quantcast, TrustArc, Complianz, HubSpot, Sourcepoint and the generic
//      cookie-banner names). It stays in place, so a banner that appears later is
//      hidden too.
//   2. Any fixed or sticky element that talks about cookies or consent and has an
//      accept, reject or settings button: a bar along the bottom, a modal, or a box
//      in a corner, also inside open shadow roots. It is hidden with an inline
//      `display: none !important`.
// Returns { hidden, found }: how many were showing and hidden, and their names.
// showConsent() undoes both passes.
export function hideConsent() {
  const SELECTORS = [
    '#onetrust-consent-sdk', '#onetrust-banner-sdk', '.onetrust-pc-dark-filter',
    '#CybotCookiebotDialog', '#CybotCookiebotDialogBodyUnderlay', '#CookiebotWidget',
    '#didomi-host', '#didomi-popup', '.didomi-popup-backdrop',
    '#usercentrics-root', '#usercentrics-cmp-ui',
    '.osano-cm-window', '.osano-cm-dialog',
    '#iubenda-cs-banner', '.iubenda-cs-container', '#iubenda-iframe',
    '#termly-code-snippet-support', '[class^="termly-styles-module-root"]',
    '.cky-consent-container', '.cky-overlay', '.cky-btn-revisit-wrapper', '#cookie-law-info-bar',
    '#qc-cmp2-container', '.qc-cmp2-container',
    '#truste-consent-track', '#consent_blackbar', '.truste_overlay', '.truste_box_overlay', '#trustarc-banner-overlay',
    '.cmplz-cookiebanner', '#hs-eu-cookie-confirmation', '.fc-consent-root', '[id^="sp_message_container"]',
    '#CookieConsent', '.cc-window', '.cc-revoke', '.klaro', '#cookiescript_injected', '#axeptio_overlay',
    '#tarteaucitronRoot', '#BorlabsCookieBox', '#moove_gdpr_cookie_info_bar', '[fs-cc="banner"]',
    '#cookie-banner', '#cookieBanner', '#cookie-consent', '#cookie-notice', '.cookie-banner', '.cookie-consent', '.cookie-notice',
  ];
  const showing = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const found = [];
  let hidden = 0;
  for (const sel of SELECTORS) {
    const el = document.querySelector(sel);
    // A tool's root is often an empty box around a fixed banner: count it when it shows text.
    if (el && (showing(el) || (getComputedStyle(el).display !== 'none' && (el.innerText || '').trim()))) {
      found.push(sel);
      hidden += 1;
    }
  }
  if (!document.getElementById('trove-hide-consent')) {
    const style = document.createElement('style');
    style.id = 'trove-hide-consent';
    style.textContent = `${SELECTORS.join(',')}{display:none!important;visibility:hidden!important}`;
    (document.head || document.documentElement).append(style);
  }

  const COOKIE = /cookie|consent|gdpr|ccpa|tracking technolog/i;
  const PRIVACY = /privacy/i;
  const ACTION = /^(accept|agree|allow|reject|decline|deny|refuse|ok|okay|got it|i understand|understood|dismiss|close|manage|preferences|settings|customi[sz]e|necessary|only necessary|essential|continue without|[×✕✖x]$)/i;
  const ACCEPT_REJECT = /^(accept|agree|allow|reject|decline|deny|refuse)/i;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // Every element, including those inside open shadow roots (Jimo's banner is a
  // fixed box in a shadow root on an unnamed div).
  const all = [];
  const collect = (root) => {
    for (const el of root.querySelectorAll('*')) {
      all.push(el);
      if (el.shadowRoot) collect(el.shadowRoot);
    }
  };
  if (document.body) collect(document.body);
  for (const el of all) {
    if (el.closest('[data-trove-hidden]') || el.id === 'trove-hide-consent') continue;
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
    if (!showing(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 120 || r.height < 30) continue;
    const text = (el.innerText || '').slice(0, 4000);
    if (!text || text.length > 3000) continue;
    // Each button's text and its accessible name: a close button is often just "×".
    // An icon-only button (no text, no label, just an svg) counts as a close button.
    const buttons = [...el.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"]')].flatMap((b) => {
      const names = [b.innerText || b.value || '', b.getAttribute('aria-label') || '', b.getAttribute('title') || ''].map((t) => t.trim()).filter(Boolean);
      return names.length ? names : b.querySelector('svg, img') ? ['×'] : [];
    });
    const cookie = COOKIE.test(text) && buttons.some((t) => ACTION.test(t));
    const privacy = PRIVACY.test(text) && buttons.some((t) => ACCEPT_REJECT.test(t));
    if (!cookie && !privacy) continue;
    // A bar along the bottom (or top), a modal over the middle, or a box in a corner;
    // never a full-height panel that is most of the page.
    const bar = r.height < vh * 0.6;
    const modal = r.top < vh / 2 && r.bottom > vh / 2;
    if (!bar && !modal) continue;
    if (r.width * r.height > vw * vh * 0.95 && text.length > 1500) continue;
    el.setAttribute('data-trove-hidden', el.style.getPropertyValue('display') || '');
    el.style.setProperty('display', 'none', 'important');
    const inShadow = el.getRootNode() !== document;
    found.push(`${inShadow ? 'shadow ' : ''}${el.id ? `#${el.id}` : el.tagName.toLowerCase()}`);
    hidden += 1;
  }
  return { hidden, found };
}

// Brings back what hideConsent hid, so the reader's page is as it was.
export function showConsent() {
  document.getElementById('trove-hide-consent')?.remove();
  const marked = [...document.querySelectorAll('[data-trove-hidden]')];
  const walk = (root) => {
    for (const el of root.querySelectorAll('*')) {
      if (!el.shadowRoot) continue;
      marked.push(...el.shadowRoot.querySelectorAll('[data-trove-hidden]'));
      walk(el.shadowRoot);
    }
  };
  walk(document);
  for (const el of marked) {
    const was = el.getAttribute('data-trove-hidden');
    if (was) el.style.setProperty('display', was);
    else el.style.removeProperty('display');
    el.removeAttribute('data-trove-hidden');
  }
}

// What scrolls the page. Usually the window; on a page that keeps the window still
// and scrolls a container instead (a full-height wrapper with overflow: auto, common
// with smooth-scroll setups), the largest scrollable element, which is marked
// with data-trove-scroller so scrollPage can find it again.
// Returns { H, h, y, inner }: the scroll height, the visible height, where it is
// now, and whether it is a container.
export function findScroller() {
  for (const el of document.querySelectorAll('[data-trove-scroller]')) el.removeAttribute('data-trove-scroller');
  const doc = document.scrollingElement || document.documentElement;
  const vh = window.innerHeight;
  const vw = window.innerWidth;
  const win = { H: Math.max(doc.scrollHeight, document.body ? document.body.scrollHeight : 0), h: vh, y: window.scrollY, inner: false };
  // The window scrolls when a nudge moves it.
  const y0 = window.scrollY;
  window.scrollTo({ top: y0 > 0 ? y0 - 1 : 1, behavior: 'instant' });
  const winScrolls = window.scrollY !== y0;
  window.scrollTo({ top: y0, behavior: 'instant' });
  if (winScrolls && win.H >= vh * 2.1) return win;

  let best = null;
  for (const el of document.querySelectorAll('body *')) {
    if (el.scrollHeight <= el.clientHeight + 50) continue;
    if (el.clientHeight < vh * 0.5 || el.clientWidth < vw * 0.5) continue;
    const oy = getComputedStyle(el).overflowY;
    if (oy !== 'auto' && oy !== 'scroll' && oy !== 'overlay') continue;
    if (!best || el.scrollHeight > best.scrollHeight) best = el;
  }
  if (!best || best.scrollHeight <= win.H) return win;
  best.setAttribute('data-trove-scroller', '');
  return { H: best.scrollHeight, h: best.clientHeight, y: best.scrollTop, inner: true };
}

// Where the container findScroller marked sits in the window, in CSS px
// ({ x, y, w, h }), or null when the window scrolls. A stitched capture keeps only
// this box from the frames after the first: what is around it (a fixed frame, a
// sidebar) stays put while it scrolls.
export function scrollerBox() {
  const el = document.querySelector('[data-trove-scroller]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(el.clientHeight) };
}

// Scrolls what findScroller found (the window when it found no container).
export function scrollPage(top) {
  const el = document.querySelector('[data-trove-scroller]');
  if (el) el.scrollTo({ top, behavior: 'instant' });
  else window.scrollTo({ top, behavior: 'instant' });
}

// Scrolls down to `to` px and back to the top, so lazy images load and scroll-in
// animations play before the tall capture: two thirds of a screen every 160 ms
// (`pace` stretches every wait), then it waits for the images in the first `to` px
// to decode (at most 1.5 s) and for the animations there that end within a second
// (at most 1 s): an image that never loads (lazy, further down) or an animation
// that runs for a long time no longer holds the capture up. Uses the container that
// findScroller marked, or the window. Resolves when back at the top.
export function wakePage(to, pace = 1) {
  const el = document.querySelector('[data-trove-scroller]');
  const go = (top) => (el ? el.scrollTo({ top, behavior: 'instant' }) : window.scrollTo({ top, behavior: 'instant' }));
  const scrolled = () => (el ? el.scrollTop - el.getBoundingClientRect().top : window.scrollY);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const within = (ms, p) => Promise.race([p, sleep(ms)]);
  const step = Math.max(300, Math.round(window.innerHeight * 0.66));
  const inside = (node) => {
    const r = node.getBoundingClientRect();
    const top = r.top + scrolled();
    return r.width > 0 && r.height > 0 && top < to && top + r.height > 0;
  };
  return (async () => {
    for (let y = step; ; y += step) {
      go(Math.min(y, to));
      await sleep(160 * pace);
      if (y >= to) break;
    }
    const images = [...document.images].filter((img) => !img.complete && inside(img));
    await within(1500 * pace, Promise.all(images.map((img) => img.decode().catch(() => {}))));
    const soon = document.getAnimations().filter((a) => {
      if (a.playState !== 'running') return false;
      const t = a.effect?.getComputedTiming();
      if (!t || t.endTime === Infinity) return false;
      const left = t.endTime - (t.localTime || 0);
      const target = a.effect?.target;
      return left < 1000 * pace && (!target || !target.getBoundingClientRect || inside(target));
    });
    await within(1000 * pace, Promise.all(soon.map((a) => a.finished.catch(() => {}))));
    go(0);
    await sleep(300 * pace);
  })();
}

// Hides scrollbars (the window's and any container's) while capturing, so none shows
// as a strip down the side. showScrollbars() brings them back.
export function hideScrollbars() {
  if (document.getElementById('trove-hide-scrollbars')) return;
  const style = document.createElement('style');
  style.id = 'trove-hide-scrollbars';
  style.textContent = 'html,body,*{scrollbar-width:none!important}::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}';
  (document.head || document.documentElement).append(style);
}

export function showScrollbars() {
  document.getElementById('trove-hide-scrollbars')?.remove();
}

// Before every frame after the first of a stitched tall capture: hides every fixed or
// sticky element (headers, chat buttons, cookie bars) so it appears only once, at the
// top. Run before each frame, it also catches what turns fixed further down the page
// (a header that sticks after the hero, a pinned section). The container findScroller
// marked, and a fixed frame around it, stay: their content is what scrolls.
// visibility keeps the layout as it was. showFixed() brings them back.
export function hideFixed() {
  const scroller = document.querySelector('[data-trove-scroller]');
  let n = 0;
  for (const el of document.querySelectorAll('body *')) {
    if (el.hasAttribute('data-trove-fixed')) continue;
    if (scroller && el.contains(scroller)) continue;
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'sticky') continue;
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    el.setAttribute('data-trove-fixed', el.style.getPropertyValue('visibility') || '');
    el.style.setProperty('visibility', 'hidden', 'important');
    n += 1;
  }
  return n;
}

// Hides what sits at these window points ([{ x, y }]: things the seam check found
// staying put while the page scrolled, a "Menu" label that is not position: fixed),
// the way hideFixed hides fixed elements, so a second take shows them once. Something
// as big as a third of the window (a canvas behind the page) is left alone.
// showFixed() brings them back. Returns how many it hid.
export function hideAt(points) {
  const area = window.innerWidth * window.innerHeight;
  const scroller = document.querySelector('[data-trove-scroller]');
  let n = 0;
  for (const { x, y } of points || []) {
    const el = document.elementsFromPoint(x, y).find((e) => {
      if (e === document.documentElement || e === document.body || e.hasAttribute('data-trove-fixed')) return false;
      if (scroller && e.contains(scroller)) return false;
      const r = e.getBoundingClientRect();
      return r.width * r.height < area * 0.35;
    });
    if (!el) continue;
    el.setAttribute('data-trove-fixed', el.style.getPropertyValue('visibility') || '');
    el.style.setProperty('visibility', 'hidden', 'important');
    n += 1;
  }
  return n;
}

export function showFixed() {
  for (const el of document.querySelectorAll('[data-trove-fixed]')) {
    const was = el.getAttribute('data-trove-fixed');
    if (was) el.style.setProperty('visibility', was);
    else el.style.removeProperty('visibility');
    el.removeAttribute('data-trove-fixed');
  }
}

// A count, kept in the page, of the captures running in it (the popup's top shot and
// the background's tall picture can overlap). The banners and scrollbars come back
// only when the last one releases. Each returns the count after the change.
export function holdClean() {
  const n = Number(document.documentElement.getAttribute('data-trove-hold') || 0) + 1;
  document.documentElement.setAttribute('data-trove-hold', String(n));
  return n;
}

export function releaseClean() {
  const n = Math.max(0, Number(document.documentElement.getAttribute('data-trove-hold') || 0) - 1);
  if (n) document.documentElement.setAttribute('data-trove-hold', String(n));
  else document.documentElement.removeAttribute('data-trove-hold');
  return n;
}
