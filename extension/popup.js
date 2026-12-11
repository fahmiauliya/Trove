// The popup (Extension v3): the page's screenshot, an optional note and Save.
// Views: loading · ready · already · saving · saved · error · setup · blocked.
// The folder (last used), page type (guessed from the address) and name (the page title)
// are filled in for you. Saves and the tall picture run in background.js, so Esc can
// close the popup while one is going; Save can be pressed while the tall picture is
// still coming. Once a page is saved the popup closes after a second and the Trove
// icon shows a check on that page (lib/saved-icon.js).

import { cleanUrl, findDuplicate, folderNames, guessPageType, isSavableUrl, normalizeUrl, trimTitle } from './lib/core.js';
import { createClient } from './lib/github.js';
import { captureSettled, fullWidthView, retakeShot, screenshotToWebp } from './lib/image.js';
import { captureTab as captureWindow, withoutConsent as cleanWhile } from './lib/tall.js';
import { SAVE_PREFIX } from './lib/saves.js';
import { savedUrls, SAVED_KEY } from './lib/saved-icon.js';
import { getSettings } from './lib/settings.js';
import { popupView, NOTE_LIMIT } from './lib/popup-view.js';

// The public site (Vercel deploys it from main).
const SITE = 'https://trove-collection.vercel.app';
// The popup closes this long after Saved shows (Figma: "closes after a second").
const CLOSE_AFTER = 1000;
const params = new URLSearchParams(location.search);
// ?keep=1 keeps it open after a save (the browser test and the screenshots use it).
const KEEP_OPEN = params.has('keep');

const $ = (id) => document.getElementById(id);
const el = {
  popup: $('popup'),
  favicon: $('favicon'),
  site: $('site'),
  settings: $('settings'),
  media: $('media'),
  shot: $('shot'),
  shotEmpty: $('shot-empty'),
  shotMsg: $('shot-msg'),
  shotTitle: $('shot-title'),
  shotBody: $('shot-body'),
  badge: $('badge'),
  shotHint: $('shot-hint'),
  shotHintText: document.querySelector('#shot-hint .shot-hint__text'),
  retake: $('retake'),
  noteBox: $('note-box'),
  noteInput: $('note-input'),
  noteToggle: $('note-toggle'),
  noteCount: $('note-count'),
  primary: $('primary'),
  primaryLabel: $('primary-label'),
  message: $('message'),
  messageText: $('message-text'),
  messageLink: $('message-link'),
};

const s = {
  view: 'loading',
  tab: null,
  url: '',
  title: '',
  settings: null,
  client: null,
  base: null, // { commitSha, treeSha, tree }
  tree: [],
  lastFolder: [],
  // what is saved
  name: '',
  tags: [],
  folderPath: [],
  pageType: 'other',
  noteOn: false,
  noteText: '',
  // screenshots
  webpB64: null,
  shotUrl: '',
  shotEdge: '',
  shotFlat: false, // the capture still looked like a loading screen after the retries
  retaking: false,
  retakeFlat: false,
  // background.js's tall picture: { status: 'loading' | 'ok' | 'failed', webp, k, n }
  tall: null,
  // already in Trove
  dup: null, // { node, trail, path }
  // results
  error: null, // { kind, message, action: 'load' | 'save' | 'resave' }
  result: null,
  mode: 'new',
};

// ---- helpers ----------------------------------------------------------------

// The popup is opened with a click, so focus moved by code shows no ring until the
// last input was a key (then the ring helps: it shows where Enter goes).
let lastInput = 'pointer';
function focusInCode(target) {
  if (!target) return;
  document.body.classList.toggle('quiet-focus', lastInput !== 'key');
  target.focus({ preventScroll: true });
}

const fromFile = () => s.settings?.source === 'file';
const noteToSave = () => (s.noteOn ? s.noteText.trim().slice(0, NOTE_LIMIT) : '');

function siteLabel() {
  try {
    const u = new URL(s.url);
    if (!isSavableUrl(s.url)) return s.url;
    const text = `${u.hostname.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname}`;
    const branch = s.settings && s.settings.branch !== 'main' ? `  ·  ${s.settings.branch}` : '';
    return text + branch;
  } catch {
    return s.url;
  }
}

// The site's own icon through Chrome's favicon cache (the "favicon" permission);
// the Trove icon when there is none.
function showFavicon() {
  if (!s.url || !isSavableUrl(s.url) || !chrome.runtime?.getURL) return;
  const u = new URL(chrome.runtime.getURL('/_favicon/'));
  u.searchParams.set('pageUrl', s.url);
  u.searchParams.set('size', '32');
  el.favicon.addEventListener('error', () => { el.favicon.src = 'icons/icon-32.png'; }, { once: true });
  el.favicon.src = u.toString();
}

// ---- render -----------------------------------------------------------------

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function replay(n, cls) {
  n.classList.remove(cls);
  void n.offsetWidth; // restart the animation
  n.classList.add(cls);
}

// The blank-screenshot note rises in (160ms) and fades out (120ms); a timer backs up
// animationend, which a hidden popup window may never fire.
let hintLeaving = null;
function showShotHint(show) {
  const n = el.shotHint;
  const shown = !n.hidden && !hintLeaving;
  if (show === shown) return;
  if (show) {
    if (hintLeaving) hintLeaving();
    n.classList.remove('shot-hint--out');
    n.inert = false;
    n.hidden = false;
    replay(n, 'shot-hint--in');
    return;
  }
  n.classList.remove('shot-hint--in');
  n.classList.add('shot-hint--out');
  n.inert = true;
  let timer = 0;
  const done = () => {
    clearTimeout(timer);
    n.removeEventListener('animationend', done);
    hintLeaving = null;
    n.classList.remove('shot-hint--out');
    n.hidden = true;
    n.inert = false;
  };
  hintLeaving = done;
  n.addEventListener('animationend', done);
  timer = setTimeout(done, 200);
}

// A successful Retake: the old screenshot fades out over the new one.
function crossfadeShot(newSrc) {
  const img = el.shot;
  if (reducedMotion() || img.hidden || !img.getAttribute('src')) return;
  const old = img.cloneNode();
  old.removeAttribute('id');
  old.alt = '';
  old.className = 'shot-fade';
  Object.assign(old.style, { left: '0', top: '0', width: '100%', height: 'auto' });
  img.after(old);
  const remove = () => old.remove();
  const preload = new Image();
  preload.src = newSrc;
  preload.decode().catch(() => {}).then(() => {
    old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease', fill: 'forwards' }).finished.then(remove, remove);
    setTimeout(remove, 400);
  });
}

let shownView = null;
function render() {
  const v = popupView(s, { fromFile: fromFile() });
  const changed = s.view !== shownView;

  el.popup.dataset.view = s.view;
  el.popup.setAttribute('aria-busy', String(s.view === 'saving' || s.view === 'loading'));
  el.popup.classList.toggle('is-loading', s.view === 'loading' && !s.shotUrl);
  el.site.textContent = siteLabel();
  el.settings.hidden = !v.settings;
  el.settings.disabled = s.view === 'saving';

  // the screenshot, or a message on the grey card
  const src = v.shot ? s.shotUrl : '';
  el.shot.hidden = !src;
  el.shotEmpty.hidden = Boolean(src);
  if (src && el.shot.getAttribute('src') !== src) el.shot.src = src;
  el.shotMsg.hidden = !v.cardMessage;
  if (v.cardMessage) {
    el.shotTitle.textContent = v.cardMessage.title;
    el.shotBody.textContent = v.cardMessage.body;
  }
  el.badge.hidden = !v.badge;
  el.media.dataset.tall = s.tall?.status || '';
  showShotHint(Boolean(src && s.shotFlat && ['ready', 'already', 'loading'].includes(s.view)));
  const hintText = s.retakeFlat ? 'Still looks blank. Try again in a moment.' : 'Looks blank, the page may still be loading.';
  if (el.shotHintText.textContent !== hintText) el.shotHintText.textContent = hintText;
  el.retake.setAttribute('aria-disabled', String(s.retaking));
  if (s.retaking) el.retake.setAttribute('aria-busy', 'true');
  else el.retake.removeAttribute('aria-busy');

  // the note box
  el.noteBox.classList.toggle('notebox--on', s.noteOn);
  el.noteToggle.setAttribute('aria-checked', String(s.noteOn));
  el.noteToggle.setAttribute('aria-disabled', String(!v.noteEditable));
  el.noteInput.hidden = !s.noteOn;
  el.noteInput.disabled = !v.noteEditable;
  if (document.activeElement !== el.noteInput && el.noteInput.value !== s.noteText) el.noteInput.value = s.noteText;
  el.noteCount.hidden = !s.noteOn;
  el.noteCount.textContent = `${[...s.noteText].length}/${NOTE_LIMIT}`;

  // Save
  const b = v.button;
  el.primary.className = `pill${b.disabled && !b.saving ? ' pill--off' : ''}${b.saving ? ' pill--saving' : ''}${b.saved ? ' pill--saved' : ''}`;
  el.primary.setAttribute('aria-disabled', String(b.disabled));
  if (el.primaryLabel.textContent !== b.label) el.primaryLabel.textContent = b.label;
  el.primary.setAttribute('aria-label', b.aria || b.label);

  // the line under it
  el.message.hidden = !v.message;
  if (v.message) {
    el.message.className = `strip${v.message.alert ? ' strip--alert' : ''}`;
    el.message.setAttribute('role', v.message.alert ? 'alert' : 'status');
    el.messageText.textContent = v.message.text;
    el.messageLink.hidden = !v.message.link;
    if (v.message.link) el.messageLink.textContent = v.message.link;
  }

  if (changed && shownView !== null) {
    if (!el.message.hidden) replay(el.message, 'fade-in');
    if (v.badge) replay(el.badge, 'pop-in');
  }
  shownView = s.view;
}

// ---- loading ----------------------------------------------------------------

async function activeTab() {
  // ?tab=<id> targets a given tab (used by the automated browser test).
  const forced = Number(params.get('tab'));
  if (forced) return chrome.tabs.get(forced);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function capture() {
  try {
    // A flat capture is most likely a loading screen: wait and take it again.
    const { shot: webp, flat } = await withoutConsent(() => captureSettled(takeShot));
    useShot(webp, flat);
  } catch (err) {
    console.warn('Trove: no screenshot', err?.message);
  }
}

// Cookie and consent banners and scrollbars are hidden (with CSS, nothing is clicked)
// while the captures are taken, then brought back once the last capture is done.
const withoutConsent = (run) => cleanWhile(s.tab.id, run);
// The saved preview (480 × 300) and, for the popup, the whole width of the capture.
const takeShot = () => captureWindow(s.tab.windowId).then(async (png) => {
  const shot = await screenshotToWebp(png);
  shot.view = await fullWidthView(png).catch(() => shot.dataUrl);
  return shot;
});

// The tall picture: background.js takes it (see lib/tall.js) and tells the popup how far
// it is. It starts as soon as the top screenshot is in; Save need not wait for it.
function useTall(state) {
  if (!state) return;
  s.tall = state;
  render();
}
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'tall' && msg.tabId === s.tab?.id && msg.url === normalizeUrl(s.url)) useTall(msg.state);
});

async function startTall() {
  const state = await chrome.runtime.sendMessage({ type: 'tall-start', tab: { id: s.tab.id, windowId: s.tab.windowId }, url: s.url }).catch(() => null);
  useTall(state);
}

// What a save sends with the preview. The tall picture goes with it when the popup
// already has it (the copy in background.js is gone if Chrome stopped the worker).
// While it is still coming, the tab goes instead and background.js waits for it.
function shotsForSave() {
  const t = s.tall;
  if (t?.status === 'ok' && t.webp?.dataUrl) {
    const base64 = t.webp.dataUrl.slice(t.webp.dataUrl.indexOf(',') + 1);
    return { tall: base64, trimmed: Boolean(t.webp.trimmed), edge: t.webp.edge || s.shotEdge || undefined };
  }
  const tall = t && t.status !== 'failed' ? { tallTab: s.tab.id, tallWindow: s.tab.windowId } : {};
  return { ...tall, edge: s.shotEdge || undefined };
}

function useShot(webp, flat) {
  s.shotFlat = flat;
  s.shotEdge = webp.edge || '';
  s.webpB64 = webp.base64;
  s.shotUrl = webp.view || webp.dataUrl;
  el.shot.dataset.bytes = String(webp.size);
}

async function retake() {
  if (s.retaking) return;
  s.retaking = true;
  render();
  try {
    const { shot, flat } = await withoutConsent(() => retakeShot(takeShot));
    if (!flat) crossfadeShot(shot.view || shot.dataUrl);
    s.retakeFlat = flat;
    useShot(shot, flat);
  } catch (err) {
    console.warn('Trove: retake failed', err?.message);
  }
  s.retaking = false;
  render();
  if (s.shotFlat) {
    if (document.activeElement === document.body) focusInCode(el.retake);
  } else if (document.activeElement === el.retake || document.activeElement === document.body) focusInCode(el.primary);
}
el.retake.addEventListener('click', retake);

function errorState(err, action) {
  const kind = err.kind === 'token' || err.status === 401 ? 'token' : err.kind === 'access' || (err.status === 403 && err.kind !== 'rate') ? 'access' : err.kind || 'other';
  s.error = { kind, message: err.message || String(err), action };
  s.view = 'error';
}

// Every page in Trove, for the check on the toolbar icon (background.js reads it).
function rememberSaved(tree) {
  chrome.storage.local.set({ [SAVED_KEY]: savedUrls(tree) }).catch(() => {});
}

async function load() {
  s.view = 'loading';
  render();
  try {
    s.client = createClient({ token: s.settings.token, repo: s.settings.repo, branch: s.settings.branch });
    s.base = await s.client.load();
  } catch (err) {
    errorState(err, 'load');
    render();
    focusInCode(el.primary);
    return;
  }
  s.tree = s.base.tree;
  rememberSaved(s.tree);
  const dup = findDuplicate(s.tree, s.url);
  if (dup) {
    // Already in Trove: Update saves today's screenshot (and the note) on it.
    s.dup = dup;
    s.mode = 'update';
    s.name = dup.node.name;
    s.tags = [...(dup.node.tags || [])];
    s.folderPath = [...dup.path];
    s.pageType = dup.node.pageType || undefined;
    s.view = 'already';
    render();
    focusInCode(el.primary);
    chrome.runtime.sendMessage({ type: 'saved-here', tabId: s.tab.id, url: s.url }).catch(() => {});
    return;
  }
  s.mode = 'new';
  const last = s.lastFolder;
  if (last.length && folderNames(s.tree, last).length === last.length) s.folderPath = [...last];
  s.view = 'ready';
  render();
  if (!document.activeElement || document.activeElement === document.body || document.activeElement === el.primary) focusInCode(el.primary);
}

// ---- saving -----------------------------------------------------------------

// While it is open the popup holds a port to background.js, so a save that fails after
// it closed gets a notification there (and one that fails while it is open does not).
let port = null;
function holdPort() {
  if (port || !s.url) return;
  try {
    port = chrome.runtime.connect({ name: 'popup' });
    port.onDisconnect.addListener(() => { port = null; });
    port.postMessage({ url: s.url });
  } catch {
    port = null;
  }
}

// Esc while a save is being handed over waits until it is written down: from then on
// background.js runs it whether or not the popup is open.
let handingOver = null;
function closePopup() {
  if (handingOver) handingOver.finally(() => window.close());
  else window.close();
}

// Sends a save to background.js and waits for its answer. A save is first written down
// (lib/saves.js): that write wakes the worker, so the save runs even if the popup is
// closed right away. If the answer never comes (Chrome stopped the worker), the popup
// waits for the save a new worker is running, or asks what became of it.
async function ask(msg) {
  holdPort();
  if (msg.type === 'save') {
    msg.req.id = msg.req.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    handingOver = chrome.storage.local
      .set({ [`${SAVE_PREFIX}${normalizeUrl(msg.req.url)}`]: { state: 'queued', req: msg.req, at: Date.now() } })
      .catch((err) => console.warn('Trove: could not hand the save over', err?.message))
      .finally(() => { handingOver = null; });
    await handingOver;
  }
  try {
    const res = await chrome.runtime.sendMessage(msg);
    if (res) return res;
  } catch (err) {
    console.warn('Trove: no answer to the save', err?.message);
  }
  const later = await chrome.runtime.sendMessage({ type: 'wait', url: s.url }).catch(() => null);
  if (later) return later;
  const lost = await chrome.runtime.sendMessage({ type: 'failed', url: s.url }).catch(() => null);
  if (lost?.error) return lost.error;
  return { ok: false, kind: 'interrupted', message: 'The save did not finish: the extension stopped before GitHub answered. Try again.' };
}

async function save() {
  const req = {
    mode: s.mode,
    url: s.url,
    tabId: s.tab.id,
    name: s.name.trim() || cleanUrl(s.url),
    tags: s.tags,
    folderPath: s.folderPath,
    newFolder: '',
    webp: s.webpB64,
    // An older bookmark keeps no type until one is picked (no guessed types on old entries).
    pageType: s.mode === 'new' ? s.pageType : s.pageType || undefined,
    ...shotsForSave(),
    note: noteToSave(),
  };
  s.view = 'saving';
  render();
  finish(await ask({ type: 'save', req }), req);
}

let closeTimer = 0;
function finish(res, req) {
  if (res?.ok) {
    s.result = { ...res, note: req?.note || '' };
    s.name = res.entry.name;
    s.view = 'saved';
    render();
    focusInCode(el.primary);
    // Saved shows for a second, then the popup closes (the icon keeps the check).
    if (!KEEP_OPEN) closeTimer = setTimeout(() => window.close(), CLOSE_AFTER);
    return;
  }
  if (res?.code === 'DUPLICATE') {
    load();
    return;
  }
  errorState(res || { message: 'The save did not finish.', kind: 'other' }, req ? 'save' : 'resave');
  render();
  focusInCode(el.primary);
}

// A save that failed after its popup closed: try it again as it was sent.
async function resave() {
  s.view = 'saving';
  render();
  finish(await ask({ type: 'resave', url: s.url }), null);
}

// Open in Trove: the bookmark's own page. Just saved, it is live after the site
// rebuilds (about a minute); ?new=1 makes the page say so instead of "not found".
function openInTrove() {
  const r = s.result;
  const id = r ? r.entry.id : s.dup?.node.id;
  if (!id) return;
  clearTimeout(closeTimer);
  chrome.tabs.create({ url: `${SITE}/bookmarks/${encodeURIComponent(id)}${r ? '?new=1' : ''}` });
  window.close();
}

function primaryAction() {
  if (el.primary.getAttribute('aria-disabled') === 'true') return;
  switch (s.view) {
    case 'ready':
    case 'already':
      save();
      break;
    case 'saved':
      openInTrove();
      break;
    case 'error':
      if (['token', 'access', 'branch', 'notfound'].includes(s.error.kind)) chrome.runtime.openOptionsPage();
      else if (s.error.action === 'resave') resave();
      else if (s.error.action === 'save') save();
      else load();
      break;
    case 'setup':
      chrome.runtime.openOptionsPage();
      break;
    default:
  }
}

function setNote(on) {
  if (el.noteToggle.getAttribute('aria-disabled') === 'true') return;
  s.noteOn = on;
  render();
  if (on) focusInCode(el.noteInput);
}

// ---- events -----------------------------------------------------------------

el.primary.addEventListener('click', primaryAction);
el.settings.addEventListener('click', () => chrome.runtime.openOptionsPage());
el.noteToggle.addEventListener('click', () => setNote(!s.noteOn));
el.messageLink.addEventListener('click', () => {
  if (s.view === 'already') openInTrove();
  else chrome.runtime.openOptionsPage();
});
el.noteInput.addEventListener('input', () => {
  // 50 characters (maxlength counts UTF-16 units; this counts what you see).
  const chars = [...el.noteInput.value];
  if (chars.length > NOTE_LIMIT) el.noteInput.value = chars.slice(0, NOTE_LIMIT).join('');
  s.noteText = el.noteInput.value;
  render();
});

document.addEventListener('pointerdown', () => { lastInput = 'pointer'; }, true);
document.addEventListener('keydown', (e) => {
  lastInput = 'key';
  if (e.key === 'Tab') document.body.classList.remove('quiet-focus');
}, true);

document.addEventListener('keydown', (e) => {
  const t = e.target;
  if (e.key === 'Escape') {
    closePopup();
    return;
  }
  if (e.key !== 'Enter' || e.isComposing) return;
  const cmd = e.metaKey || e.ctrlKey;
  // Enter on another button (the toggle, settings, Retake) presses that button.
  // Enter in the note, on the page or on Save saves; ⌘/Ctrl + Enter always does.
  if (!cmd && t instanceof HTMLButtonElement && t !== el.primary) return;
  e.preventDefault();
  primaryAction();
});

// ---- start ------------------------------------------------------------------

async function init() {
  chrome.runtime.sendMessage({ type: 'opened' }).catch(() => {});
  s.tab = await activeTab();
  s.url = s.tab?.url || '';
  s.title = s.tab?.title || '';
  if (!s.tab || !isSavableUrl(s.url)) {
    s.view = 'blocked';
    render();
    return;
  }
  showFavicon();
  s.name = trimTitle(s.title, s.url) || cleanUrl(s.url);
  s.pageType = guessPageType(s.url);
  const [settings, stored] = await Promise.all([getSettings(), chrome.storage.local.get({ lastFolder: [] })]);
  s.settings = settings;
  s.lastFolder = Array.isArray(stored.lastFolder) ? stored.lastFolder : [];
  if (!settings.token) {
    s.view = 'setup';
    render();
    focusInCode(el.primary);
    return;
  }
  holdPort();
  render();
  await capture();
  startTall();
  // A save of this page that failed after its popup closed: show its error, with Try again.
  const lost = await chrome.runtime.sendMessage({ type: 'failed', url: s.url }).catch(() => null);
  if (lost) {
    s.mode = lost.mode || 'new';
    s.name = lost.name || s.name;
    s.tags = [...(lost.tags || [])];
    errorState(lost.error, 'resave');
    render();
    focusInCode(el.primary);
    return;
  }
  // A save of this page may still be running from a popup that was closed.
  const pending = await chrome.runtime.sendMessage({ type: 'pending', url: s.url }).catch(() => false);
  if (pending) {
    s.view = 'saving';
    render();
    const res = await chrome.runtime.sendMessage({ type: 'wait', url: s.url }).catch(() => null);
    if (res?.ok) {
      finish(res);
      return;
    }
  }
  await load();
}

init().catch((err) => {
  errorState(err, 'load');
  render();
});
