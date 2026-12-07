// The popup: one card that is the Trove tile you are about to make.
// Views: loading · ready · already · saving · saved · error · setup · blocked.
// Saves and the tall picture run in background.js, so Esc can close the popup while
// one is going: Save can be pressed while the tall picture is still coming.

import {
  canonicalTag,
  cleanUrl,
  findDuplicate,
  folderNames,
  getSlug,
  guessPageType,
  isSavableUrl,
  normalizeUrl,
  PAGE_TYPES,
  pageTypeLabel,
  QUICK_TYPES,
  listTags,
  subfolders,
  suggestForPage,
  suggestTags,
  trimTitle,
} from './lib/core.js';
import { createClient } from './lib/github.js';
import { captureSettled, retakeShot, screenshotToWebp } from './lib/image.js';
import { captureTab as captureWindow, withoutConsent as cleanWhile } from './lib/tall.js';
import { SAVE_PREFIX } from './lib/saves.js';
import { getSettings } from './lib/settings.js';

// The public site (Vercel deploys it from main).
const SITE = 'https://trove-collection.vercel.app';

const $ = (id) => document.getElementById(id);
const el = {
  popup: $('popup'),
  site: $('site'),
  settings: $('settings'),
  close: $('close'),
  card: $('card'),
  badge: $('badge'),
  cardTags: $('card-tags'),
  shot: $('shot'),
  shotEmpty: $('shot-empty'),
  media: $('media'),
  secs: $('secs'),
  typeField: $('type-field'),
  types: $('types'),
  typeGuess: $('type-guess'),
  shotHint: $('shot-hint'),
  retake: $('retake'),
  shotHintText: document.querySelector('#shot-hint .shot-hint__text'),
  name: $('name'),
  nameStatic: $('name-static'),
  path: $('path'),
  folderField: $('folder-field'),
  folders: $('folders'),
  tagsField: $('tags-field'),
  tagsLabel: $('tags-label'),
  suggest: $('suggest'),
  tagChip: $('tag-chip'),
  tagInput: $('tag-input'),
  progress: $('progress'),
  done: $('done'),
  note: $('note'),
  primary: $('primary'),
  secondary: $('secondary'),
  hint: $('hint'),
  noteBox: $('note-box'),
  noteInput: $('note-input'),
  noteText: $('note-text'),
};

const ICON = {
  plus: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M6 2v8M2 6h8"/></svg>',
  x: '<svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M2 2l6 6M8 2L2 8"/></svg>',
  check: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2.5 6.2l2.3 2.3 4.7-5"/></svg>',
  chevron: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4.5 2.5L8 6l-3.5 3.5"/></svg>',
  back: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M7.5 2.5L4 6l3.5 3.5"/></svg>',
  bookmark: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M4 2.5h8v11l-4-3-4 3z"/></svg>',
  offline: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M2 6.5a9 9 0 0 1 12 0M4.3 9a5.5 5.5 0 0 1 7.4 0M2 2l12 12"/></svg>',
  lock: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>',
  retry: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><path d="M9.8 4.6A4 4 0 1 0 10 7"/><path d="M10 2v2.8H7.2"/></svg>',
  alert: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 4.8v3.6M8 10.8v.4"/></svg>',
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
  knownTags: [],
  lastFolder: [],
  // the form
  name: '',
  tags: [],
  folderPath: [], // the chosen folder (ids)
  browse: [], // the level the folder row shows
  newFolder: null, // { parent: [...ids], name }
  newSelected: false,
  addingFolder: false,
  // screenshots
  webpB64: null,
  shotFlat: false, // the capture still looked like a loading screen after the retries
  retaking: false, // the Retake button's capture is running
  retakeFlat: false, // a Retake came back flat too: the note says so
  shotUrl: '',
  savedShotUrl: '',
  useNewShot: true,
  shotEdge: '', // the colour along the bottom of the screenshot (#rrggbb)
  // Bookmarks v2: one tall picture of the top of the page (960 × 1440), taken by
  // background.js: { status: 'loading' | 'ok' | 'failed', webp, k, n }, frame k of n
  tall: null,
  pageType: 'other',
  typeGuessed: true, // the type is the guess from the address, not picked
  typesOpen: false, // all 13 types are showing
  // already in Trove
  dup: null, // { node, trail, path }
  original: null, // { name, tags, path }
  editFields: false,
  // results
  error: null, // { kind, message, action: 'load' | 'save' }
  result: null, // { entry, folderPath, branch }
  mode: 'new',
  noteText: '', // the optional note (new bookmarks only)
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

const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const node = (tag, attrs = {}, html = '') => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  }
  if (html) n.innerHTML = html;
  return n;
};
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// True when the token comes from extension/config.local.json.
const fromFile = () => s.settings?.source === 'file';

function chosenNames() {
  const names = folderNames(s.tree, s.folderPath);
  if (s.newSelected && s.newFolder) names.push(s.newFolder.name);
  return names;
}
const chosenLabel = () => chosenNames().at(-1) || 'Bookmarks';
const pathLabel = () => ['Bookmarks', ...chosenNames()].join(' / ');

function isDirty() {
  if (!s.original) return false;
  return (
    s.name.trim() !== s.original.name ||
    s.tags.join('\n') !== s.original.tags.join('\n') ||
    !same(s.folderPath, s.original.path) ||
    s.pageType !== s.original.pageType ||
    s.newSelected ||
    (s.useNewShot && Boolean(s.webpB64))
  );
}

function siteLabel() {
  try {
    const u = new URL(s.url);
    const text = `${u.hostname.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname}`;
    const branch = s.settings && s.settings.branch !== 'main' ? `  ·  ${s.settings.branch}` : '';
    return text + branch;
  } catch {
    return s.url;
  }
}

function formatDate(added) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(added || '');
  if (!m) return '';
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) });
}

// ---- render -----------------------------------------------------------------

let shownView = null;
function replay(node, cls) {
  node.classList.remove(cls);
  void node.offsetWidth; // restart the animation
  node.classList.add(cls);
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// The note rises in (160ms) and fades out (120ms); while it leaves it takes no clicks or focus.
// A timer backs up animationend, which a hidden popup window may never fire.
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

// A successful Retake: the old screenshot fades out over the new one (160ms; 0ms with
// reduced motion). A copy of the old image sits exactly on top, then goes.
function crossfadeShot(newSrc) {
  const img = el.shot;
  if (reducedMotion() || img.hidden || !img.getAttribute('src')) return;
  const old = img.cloneNode();
  old.removeAttribute('id');
  old.alt = '';
  old.className = 'shot-fade';
  Object.assign(old.style, { left: `${img.offsetLeft}px`, top: `${img.offsetTop}px`, width: `${img.offsetWidth}px`, height: `${img.offsetHeight}px` });
  img.after(old);
  const remove = () => old.remove();
  const preload = new Image();
  preload.src = newSrc;
  preload.decode().catch(() => {}).then(() => {
    old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease', fill: 'forwards' }).finished.then(remove, remove);
    setTimeout(remove, 400);
  });
}

function render() {
  const v = s.view;
  const changed = v !== shownView;
  const editable = v === 'ready' || v === 'already' || v === 'loading';
  el.popup.classList.toggle('is-busy', v === 'saving');
  el.popup.setAttribute('aria-busy', v === 'saving' || v === 'loading' ? 'true' : 'false');
  el.site.textContent = siteLabel();
  el.settings.hidden = v === 'saved' || v === 'setup';
  el.settings.disabled = v === 'saving';
  el.close.hidden = v !== 'saved';

  renderCard(editable);

  const fields = v === 'ready' || v === 'loading' || (v === 'already' && s.editFields);
  el.typeField.hidden = !fields;
  el.folderField.hidden = !fields;
  // While all 13 types are open, the tag suggestions wait until one is picked.
  el.tagsField.hidden = !fields || s.typesOpen;
  if (fields) {
    renderTypes();
    renderFolders();
    renderSuggest();
  }

  renderNote(fields);
  el.progress.hidden = v !== 'saving';
  renderMessages();
  renderActions();
  if (changed && shownView !== null) {
    for (const n of [el.done, el.note, el.hint, $('actions')]) replay(n, 'fade-in');
    if (v === 'saved') replay(el.badge, 'pop-in');
  }
  shownView = v;
}

// The note box: under the tags while saving a new bookmark; locked while saving; the
// saved note under the card afterwards. While a note is typed the screenshot gets
// smaller so the popup stays under Chrome's 600px.
const hasNote = () => s.mode === 'new' && Boolean(s.noteText.trim());
function renderNote(fields) {
  const v = s.view;
  const saved = v === 'saved' && Boolean(s.result?.note);
  const editing = s.mode === 'new' && ((fields && !s.typesOpen) || v === 'saving');
  el.noteBox.hidden = !(editing || saved);
  el.noteInput.hidden = saved;
  el.noteText.hidden = !saved;
  if (saved) el.noteText.textContent = s.result.note;
  el.noteInput.disabled = v === 'saving';
  if (document.activeElement !== el.noteInput && el.noteInput.value !== s.noteText) el.noteInput.value = s.noteText;
  el.noteBox.classList.toggle('notebox--saved', saved);
  el.noteBox.classList.toggle('notebox--typing', editing && hasNote());
  el.popup.classList.toggle('is-noting', (editing && hasNote()) || saved);
  el.popup.classList.toggle('has-notebox', editing);
}

function renderCard(editable) {
  const v = s.view;
  // badge
  el.badge.hidden = !(v === 'saved' || v === 'already');
  if (v === 'saved') {
    el.badge.className = 'badge';
    el.badge.innerHTML = `${ICON.check}Saved`;
  } else if (v === 'already') {
    el.badge.className = 'badge badge--quiet';
    el.badge.textContent = 'In Trove';
  }

  // tags on the card
  el.cardTags.textContent = '';
  for (const tag of s.tags) {
    if (editable) {
      el.cardTags.append(
        node('button', { type: 'button', class: 'tag', 'aria-label': `Remove tag ${tag}`, onclick: () => removeTag(tag) }, `${esc(tag)} ${ICON.x}`),
      );
    } else el.cardTags.append(node('span', { class: 'tag' }, esc(tag)));
  }

  // screenshot
  const src = v === 'setup' || v === 'blocked' ? '' : s.useNewShot || !s.savedShotUrl ? s.shotUrl : s.savedShotUrl;
  el.shot.hidden = !src;
  el.shotEmpty.hidden = Boolean(src);
  if (src && el.shot.getAttribute('src') !== src) el.shot.src = src;
  renderTall(Boolean(src && src === s.shotUrl && s.tall));
  // Still a loading screen after the retries: say so on the screenshot, with Retake.
  showShotHint(Boolean(src && src === s.shotUrl && s.shotFlat && (v === 'ready' || v === 'already' || v === 'loading')));
  const hintText = s.retakeFlat ? 'Still looks blank. Try again in a moment.' : 'Looks blank, the page may still be loading.';
  if (el.shotHintText.textContent !== hintText) el.shotHintText.textContent = hintText; // role=status announces it
  el.retake.setAttribute('aria-disabled', String(s.retaking));
  if (s.retaking) el.retake.setAttribute('aria-busy', 'true');
  else el.retake.removeAttribute('aria-busy');

  // name
  const staticName = v === 'saved' || v === 'setup' || v === 'blocked';
  el.name.hidden = staticName;
  el.nameStatic.hidden = !staticName;
  el.name.disabled = v === 'saving';
  if (document.activeElement !== el.name) el.name.value = s.name;
  if (v === 'setup') el.nameStatic.textContent = 'Connect Trove once';
  else if (v === 'blocked') el.nameStatic.textContent = 'Nothing to save here';
  else el.nameStatic.textContent = s.name;

  el.path.classList.toggle('card__path--wrap', v === 'setup' || v === 'blocked');
  if (v === 'setup') el.path.textContent = 'Saving writes to your Trove repo on GitHub, so it needs a token.';
  else if (v === 'blocked') el.path.textContent = 'Open a website (http or https) and click the button again.';
  else el.path.textContent = pathLabel();
  // All 13 types open is the tallest popup; the folder chips below already name the folder.
  el.path.hidden = s.typesOpen && v !== 'setup' && v !== 'blocked';
}

// The top capture takes two thirds of the width and the tall picture stands on the
// right. While it is coming it shimmers; when it failed it offers Try again (Save
// still works without it).
let tallKey = '';
function renderTall(on) {
  el.media.classList.toggle('card__media--cap', on);
  el.secs.hidden = !on;
  const t = s.tall;
  const key = on ? `${t.status}:${t.webp?.size || 0}` : '';
  if (key === tallKey) return;
  tallKey = key;
  const hadFocus = el.secs.contains(document.activeElement);
  el.secs.textContent = '';
  if (!on) return;
  if (t.status === 'ok') {
    const span = node('span', { class: 'cap__sec cap__tall' });
    span.append(node('img', { src: t.webp.dataUrl, alt: 'The page from the top, as one tall picture' }));
    el.secs.append(span);
  } else if (t.status === 'failed') {
    el.secs.append(node('button', { type: 'button', class: 'cap__sec cap__tall is-failed', 'aria-label': 'The tall picture of the page was not captured. Try again, or save without it', onclick: () => retryTall() }, `${ICON.retry}Try again`));
  } else el.secs.append(node('span', { class: 'cap__sec cap__tall is-loading', 'aria-hidden': 'true' }));
  if (hadFocus) el.secs.firstChild?.focus?.({ preventScroll: true });
}

// Page type: three chips (Landing, Portfolio, Blog Post, or the chosen type in the
// third place) and "10 more", which opens all 13 in place.
function renderTypes() {
  const row = el.types;
  const focusKey = row.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  row.textContent = '';
  const ids = s.typesOpen ? PAGE_TYPES.map(([id]) => id) : QUICK_TYPES.includes(s.pageType) ? QUICK_TYPES : [...QUICK_TYPES.slice(0, 2), s.pageType];
  for (const id of ids) {
    row.append(node('button', { type: 'button', class: 'chip', role: 'radio', 'aria-checked': String(s.pageType === id), 'data-key': `t:${id}`, onclick: () => pickType(id) }, esc(pageTypeLabel(id))));
  }
  if (!s.typesOpen) {
    row.append(node('button', { type: 'button', class: 'chip chip--more', 'data-key': 'more', 'aria-expanded': 'false', onclick: () => openTypes() }, `${PAGE_TYPES.length - ids.length} more`));
  }
  el.typeGuess.hidden = !s.typeGuessed;
  if (focusKey) (row.querySelector(`[data-key="${CSS.escape(focusKey)}"]`) || row.querySelector('[aria-checked="true"]'))?.focus({ preventScroll: true });
}

function openTypes() {
  s.typesOpen = true;
  render();
  focusInCode(el.types.querySelector('[aria-checked="true"]') || el.types.querySelector('.chip'));
}

function pickType(id) {
  const wasOpen = s.typesOpen;
  s.pageType = id;
  s.typeGuessed = false;
  s.typesOpen = false;
  render();
  if (wasOpen) focusInCode(el.types.querySelector(`[data-key="t:${CSS.escape(id)}"]`));
}

function folderChip(label, checked, onclick, extra = {}) {
  return node('button', { type: 'button', class: 'chip', role: 'radio', 'aria-checked': String(checked), 'data-key': `f:${label}`, onclick, ...extra }, esc(label));
}

function renderFolders() {
  const row = el.folders;
  const keepScroll = row.scrollLeft;
  const focusKey = row.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  row.textContent = '';
  const loading = s.view === 'loading';

  if (s.browse.length) {
    const names = folderNames(s.tree, s.browse);
    row.append(
      node('button', { type: 'button', class: 'chip chip--back', 'data-key': 'back', 'aria-label': `Back from ${names.join(' / ')}`, title: 'Back', onclick: () => browseTo(s.browse.slice(0, -1)) }, `${ICON.back}<span>${esc(names.join(' / '))}</span>`),
    );
  } else {
    row.append(folderChip('Bookmarks', !s.folderPath.length && !s.newSelected, () => pickFolder([])));
  }

  if (!loading) {
    // The folder on the last-used path comes first at each level.
    const subs = subfolders(s.tree, s.browse);
    const lastId = same(s.lastFolder.slice(0, s.browse.length), s.browse) ? s.lastFolder[s.browse.length] : null;
    subs.sort((a, b) => (a.id === lastId ? -1 : b.id === lastId ? 1 : 0));
    for (const f of subs) {
      const path = [...s.browse, f.id];
      const checked = !s.newSelected && same(s.folderPath, path);
      const chip = folderChip(f.name, checked, () => pickFolder(path));
      if (!f.hasFolders) {
        row.append(chip);
        continue;
      }
      const inside = !s.newSelected && s.folderPath.length > path.length && same(s.folderPath.slice(0, path.length), path);
      const step = node(
        'button',
        { type: 'button', class: 'chip chip--step', 'data-key': `s:${f.id}`, 'aria-label': `Open ${f.name}`, title: `Folders in ${f.name}`, 'data-on': String(checked), onclick: () => { pickFolder(path, false); browseTo(path); } },
        ICON.chevron,
      );
      if (inside) chip.setAttribute('aria-checked', 'mixed');
      row.append(node('span', { class: 'chip-pair' }));
      row.lastChild.append(chip, step);
    }
    if (s.newFolder && same(s.newFolder.parent, s.browse)) {
      row.append(folderChip(s.newFolder.name, s.newSelected, () => selectNewFolder(), { title: 'New folder, made when you save' }));
    }
    if (s.addingFolder) {
      const label = node('label', { class: 'chip chip--add chip--typing' });
      const input = node('input', { id: 'folder-input', placeholder: 'Folder name', 'aria-label': 'New folder name', maxlength: '60', spellcheck: 'false' });
      input.addEventListener('blur', () => {
        if (s.addingFolder) commitFolder(input.value);
      });
      label.append(input);
      row.append(label);
      requestAnimationFrame(() => {
        input.focus();
        label.scrollIntoView({ inline: 'nearest', block: 'nearest' });
      });
    } else {
      row.append(node('button', { type: 'button', class: 'chip chip--add', 'data-key': 'new', 'aria-label': 'New folder', onclick: () => { s.addingFolder = true; render(); } }, `${ICON.plus}New`));
    }
  }
  row.scrollLeft = keepScroll;
  if (focusKey) (row.querySelector(`[data-key="${CSS.escape(focusKey)}"]`) || row.querySelector('[aria-checked="true"]'))?.focus({ preventScroll: true });
}

function renderSuggest() {
  const q = el.tagInput.value.trim();
  for (const b of el.suggest.querySelectorAll('button')) b.remove();
  const list = q ? suggestTags(q, s.knownTags, s.tags, 4) : suggestForPage(s.knownTags, { title: s.title, url: s.url }, s.tags, 4);
  el.tagsLabel.textContent = q ? 'Matching tags' : 'Suggested tags';
  for (const tag of list) {
    el.suggest.insertBefore(
      node('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', onmousedown: (e) => e.preventDefault(), onclick: () => addTag(tag) }, `${ICON.plus}${esc(tag)}`),
      el.tagChip,
    );
  }
  el.tagChip.classList.toggle('chip--typing', Boolean(q));
}

function note(kind, icon, title, body, actions = []) {
  el.note.hidden = false;
  el.note.className = `note${kind ? ` note--${kind}` : ''}`;
  el.note.setAttribute('role', kind === 'alert' ? 'alert' : 'status');
  el.note.innerHTML = `${icon}<div class="note__body"><p><strong>${esc(title)}</strong><span></span></p></div>`;
  const span = el.note.querySelector('span');
  for (const part of body) span.append(typeof part === 'string' ? document.createTextNode(part) : part);
  if (actions.length) {
    // The action chips get their own row across the whole note.
    const row = node('div', { class: 'note__actions' });
    row.append(...actions);
    el.note.classList.add('note--actions');
    el.note.append(row);
  }
}

function renderMessages() {
  const v = s.view;
  el.note.hidden = true;
  el.done.hidden = true;
  el.hint.hidden = true;

  if (v === 'saving') {
    el.done.hidden = false;
    el.done.textContent =
      s.mode === 'update' && !(s.useNewShot && s.webpB64)
        ? `Saving the changes to ${chosenLabel()}.`
        : hasNote()
          ? 'Uploading the screenshot and saving your note.'
          : tallComing()
            ? `Finishing the tall picture, then adding it to ${chosenLabel()}.`
            : `Uploading the screenshot and adding it to ${chosenLabel()}.`;
    el.hint.hidden = false;
    el.hint.textContent = 'Esc closes, saving carries on';
  } else if ((v === 'ready' || v === 'already') && tallComing()) {
    // A small progress line: the tall picture is still being taken, Save need not wait.
    el.hint.hidden = false;
    el.hint.textContent = s.tall.n ? `Taking the tall picture, ${Math.max(1, s.tall.k)} of ${s.tall.n}` : 'Taking the tall picture';
  } else if (v === 'saved') {
    el.done.hidden = false;
    const where = s.result.newName || folderNames(s.tree, s.result.folderPath).at(-1) || 'Bookmarks';
    const lead = s.mode === 'update' ? `Changes saved in ${where}` : `Saved to ${where} as ${/^[aeiou]/i.test(pageTypeLabel(s.pageType)) ? 'an' : 'a'} ${pageTypeLabel(s.pageType)} page`;
    if (s.result.note && s.result.branch === 'main') el.done.innerHTML = `<strong>Saved to ${esc(where)} with your note.</strong> The page is live in about a minute.`;
    else if (s.result.branch === 'main') el.done.innerHTML = `<strong>${esc(lead)}.</strong> It shows on the live site in about a minute.`;
    else el.done.innerHTML = `<strong>${esc(lead)}</strong> on the ${esc(s.result.branch)} branch. The live site only shows main.`;
  } else if (v === 'already') {
    if (s.editFields) return;
    const date = formatDate(s.dup.node.added);
    const actions = [
      node('button', { type: 'button', class: 'chip', id: 'edit-fields', onclick: () => { s.editFields = true; render(); focusInCode(el.folders.querySelector('[aria-checked="true"]') || el.name); } }, 'Edit folder and tags'),
    ];
    if (s.webpB64 && s.savedShotUrl) {
      actions.push(
        node('button', { type: 'button', class: 'chip', id: 'swap-shot', 'aria-pressed': String(s.useNewShot), onclick: () => { s.useNewShot = !s.useNewShot; render(); focusInCode($('swap-shot')); } }, s.useNewShot ? 'Keep the saved screenshot' : 'Use today’s screenshot'),
      );
    }
    note('', ICON.bookmark, date ? `You saved this on ${date}.` : 'This is already in Trove.', ['Rename it here, or open it in Trove.'], actions);
  } else if (v === 'error') {
    const e = s.error;
    if (e.kind === 'network') note('alert', ICON.offline, 'Couldn’t reach GitHub.', ['Check the connection. Your name, folder and tags are kept.']);
    else if (e.kind === 'token' && fromFile()) note('alert', ICON.lock, 'GitHub didn’t accept the token.', ['The token in extension/config.local.json may have expired or lost access to the Trove repo. Put a new one in that file, then reload the extension.']);
    else if (e.kind === 'token') note('alert', ICON.lock, 'GitHub didn’t accept the token.', ['It may have expired or lost access to the Trove repo.']);
    else if (e.kind === 'access') note('alert', ICON.lock, 'The token can’t write to the Trove repo.', [fromFile() ? 'The token in extension/config.local.json needs Contents: Read and write on that repository.' : 'Give it Contents: Read and write on that repository.']);
    else if (e.kind === 'interrupted') note('alert', ICON.alert, 'Not saved to GitHub.', [e.message]);
    else note('alert', ICON.alert, e.kind === 'branch' || e.kind === 'notfound' ? 'Check the settings.' : 'Not saved. Something went wrong.', [e.message]);
  }
}

function setButton(btn, { label, kbd, dark, disabled, spinner }) {
  btn.hidden = false;
  btn.className = `button ${dark ? 'button--dark' : 'button--light'}`;
  btn.setAttribute('aria-disabled', disabled ? 'true' : 'false');
  btn.innerHTML = `${spinner ? '<span class="spinner" aria-hidden="true"></span>' : ''}${esc(label)}${kbd ? ` <kbd>${kbd}</kbd>` : ''}`;
}

function renderActions() {
  const v = s.view;
  el.secondary.hidden = true;
  if (v === 'loading') setButton(el.primary, { label: 'Save to Trove', kbd: '↵', dark: true, disabled: true });
  else if (v === 'ready') setButton(el.primary, { label: hasNote() ? 'Save with note' : 'Save to Trove', kbd: '↵', dark: true, disabled: !s.name.trim() });
  else if (v === 'saving') setButton(el.primary, { label: 'Saving', dark: true, disabled: true, spinner: true });
  else if (v === 'saved') {
    setButton(el.secondary, { label: 'Done', kbd: 'esc' });
    setButton(el.primary, { label: 'Open in Trove', kbd: '↵', dark: true });
  } else if (v === 'already') {
    const dirty = isDirty();
    setButton(el.secondary, { label: 'Save changes', kbd: dirty ? '↵' : '', dark: dirty, disabled: !dirty });
    setButton(el.primary, { label: 'Open in Trove', kbd: dirty ? '' : '↵', dark: !dirty });
  } else if (v === 'error') {
    const label = s.error.kind === 'token' || s.error.kind === 'access' ? 'Fix token' : s.error.kind === 'branch' || s.error.kind === 'notfound' ? 'Open settings' : 'Try again';
    setButton(el.primary, { label, kbd: '↵', dark: true });
  } else if (v === 'setup') setButton(el.primary, { label: 'Open setup', kbd: '↵', dark: true });
  else if (v === 'blocked') setButton(el.primary, { label: 'Close', kbd: 'esc', dark: true });
}

// ---- form actions -----------------------------------------------------------

function addTag(raw) {
  const tag = canonicalTag(raw, s.knownTags);
  if (tag && !s.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) s.tags.push(tag);
  el.tagInput.value = '';
  render();
  el.tagInput.focus();
}

function removeTag(tag) {
  const i = s.tags.indexOf(tag);
  const hadFocus = el.cardTags.contains(document.activeElement);
  s.tags = s.tags.filter((t) => t !== tag);
  render();
  if (hadFocus) {
    const chips = el.cardTags.querySelectorAll('button.tag');
    (chips[Math.min(i, chips.length - 1)] || el.tagInput).focus({ preventScroll: true });
  }
}

function pickFolder(path, rerender = true) {
  s.folderPath = [...path];
  s.newSelected = false;
  if (rerender) render();
}

function browseTo(path) {
  s.browse = [...path];
  render();
  el.folders.scrollLeft = 0;
}

function selectNewFolder() {
  s.newSelected = true;
  s.folderPath = [...s.newFolder.parent];
  render();
}

function commitFolder(raw) {
  s.addingFolder = false;
  const name = String(raw || '').trim().replace(/\s+/g, ' ');
  if (name) {
    const existing = subfolders(s.tree, s.browse).find((f) => f.name.toLowerCase() === name.toLowerCase());
    if (existing) pickFolder([...s.browse, existing.id], false);
    else {
      s.newFolder = { parent: [...s.browse], name };
      s.newSelected = true;
      s.folderPath = [...s.browse];
    }
  }
  render();
}

// ---- loading ----------------------------------------------------------------

async function activeTab() {
  // ?tab=<id> targets a given tab (used by the automated browser test).
  const forced = Number(new URLSearchParams(location.search).get('tab'));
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
// while the captures are taken, then brought back once the last capture in the page
// (here or the tall picture in background.js) is done.
const withoutConsent = (run) => cleanWhile(s.tab.id, run);
const takeShot = () => captureWindow(s.tab.windowId).then((png) => screenshotToWebp(png));

// The tall picture: background.js takes it (see lib/tall.js) and tells the popup how
// far it is. It starts as soon as the top screenshot is in.
const tallComing = () => s.tall?.status === 'loading';
function useTall(state) {
  if (!state) return;
  s.tall = state;
  render();
}
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'tall' && msg.tabId === s.tab?.id && msg.url === normalizeUrl(s.url)) useTall(msg.state);
});

async function startTall(again = false) {
  const state = await chrome.runtime.sendMessage({ type: 'tall-start', tab: { id: s.tab.id, windowId: s.tab.windowId }, url: s.url, again }).catch(() => null);
  useTall(state);
}

async function retryTall() {
  if (tallComing()) return;
  await startTall(true);
  const b = el.secs.querySelector('button');
  if (b) focusInCode(b);
  else if (el.secs.contains(document.activeElement) || document.activeElement === document.body) focusPrimary();
}

// What a save sends with the preview. The tall picture goes with it when the popup
// already has it: the copy in background.js is gone if Chrome stopped the worker in
// the meantime (it does after about 30 s idle). While it is still coming, the tab goes
// instead and background.js waits for it (or takes it again). A failed one is left
// out. The edge colour is the screenshot's until the tall picture's replaces it.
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
  s.shotUrl = webp.dataUrl;
  el.shot.dataset.bytes = String(webp.size);
}

// Retake: one fresh capture of the tab. Still flat keeps the note (and focus on Retake);
// otherwise the note goes and focus moves to Save (a ring only after keyboard input).
async function retake() {
  if (s.retaking) return;
  s.retaking = true;
  render();
  try {
    const { shot, flat } = await withoutConsent(() => retakeShot(takeShot));
    if (!flat) crossfadeShot(shot.dataUrl);
    s.retakeFlat = flat;
    useShot(shot, flat);
  } catch (err) {
    console.warn('Trove: retake failed', err?.message);
  }
  s.retaking = false;
  render();
  if (s.shotFlat) {
    if (document.activeElement === document.body) focusInCode(el.retake);
  } else if (document.activeElement === el.retake || document.activeElement === document.body) focusPrimary(); // the note is leaving
}
el.retake.addEventListener('click', retake);

function errorState(err, action) {
  const kind = err.kind === 'token' || err.status === 401 ? 'token' : err.kind === 'access' || err.status === 403 && err.kind !== 'rate' ? 'access' : err.kind || 'other';
  s.error = { kind, message: err.message || String(err), action };
  s.view = 'error';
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
    return;
  }
  s.tree = s.base.tree;
  s.knownTags = listTags(s.tree);
  const dup = findDuplicate(s.tree, s.url);
  if (dup) {
    s.dup = dup;
    s.mode = 'update';
    s.name = dup.node.name;
    s.tags = [...(dup.node.tags || [])];
    s.folderPath = [...dup.path];
    s.browse = dup.path.slice(0, -1);
    s.pageType = dup.node.pageType || guessPageType(s.url);
    s.typeGuessed = !dup.node.pageType;
    s.original = { name: dup.node.name, tags: [...s.tags], path: [...dup.path], pageType: s.pageType };
    s.useNewShot = false;
    s.view = 'already';
    render();
    focusPrimary();
    // The screenshot already in Trove, if there is one.
    try {
      const b64 = await s.client.readBase64(s.base.commitSha, `public/previews/${getSlug(dup.node.url)}.webp`);
      if (b64) {
        s.savedShotUrl = `data:image/webp;base64,${b64}`;
      } else s.useNewShot = true;
    } catch {
      s.useNewShot = true;
    }
    render();
    return;
  }
  s.mode = 'new';
  const last = s.lastFolder;
  if (last.length && folderNames(s.tree, last).length === last.length) {
    s.folderPath = [...last];
    s.browse = last.slice(0, -1);
  }
  s.view = 'ready';
  render();
  // Not while the owner is already typing in a field (the form shows while loading).
  if (!document.activeElement || document.activeElement === document.body || document.activeElement === el.primary) focusPrimary();
}

function focusPrimary() {
  focusInCode(s.view === 'already' && isDirty() ? el.secondary : el.primary);
}

// ---- saving -----------------------------------------------------------------

// While it is open the popup holds a port to background.js, so a save that fails
// after it closed gets a notification there (and one that fails while it is open does
// not). Chrome drops the port when it stops the worker; it is opened again to save.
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

// Esc (or Done) while a save is being handed over waits until it is written down:
// from then on background.js runs it whether or not the popup is open.
let handingOver = null;
function closePopup() {
  if (handingOver) handingOver.finally(() => window.close());
  else window.close();
}

// Sends a save to background.js and waits for its answer. A save is first written down
// (lib/saves.js): that write wakes the worker, so the save runs even if the popup is
// closed right away and the worker had been stopped (before, Chrome dropped the message
// and nothing happened). The answer can still fail to come: Chrome may stop the worker
// before it replies ("The message port closed…"), which used to leave the popup on
// Saving for good. Then the popup waits for the save a new worker is running, or asks
// what became of it, and shows that.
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
  if (s.view === 'ready' && !s.name.trim()) return;
  if (el.tagInput.value.trim()) addTag(el.tagInput.value);
  const req = {
    mode: s.mode,
    url: s.url,
    name: s.name.trim(),
    tags: s.tags,
    folderPath: s.folderPath,
    newFolder: s.newSelected && s.newFolder ? s.newFolder.name : '',
    webp: s.mode === 'new' || s.useNewShot ? s.webpB64 : null,
    // An older bookmark keeps no type until one is picked (no guessed types on old entries).
    pageType: s.mode === 'new' || !s.typeGuessed ? s.pageType : undefined,
    ...(s.mode === 'new' || s.useNewShot ? shotsForSave() : {}),
    note: hasNote() ? s.noteText.trim() : '',
  };
  s.view = 'saving';
  render();
  finish(await ask({ type: 'save', req }), req);
}

function finish(res, req) {
  if (res?.ok) {
    s.result = { ...res, newName: req?.newFolder || '', note: req?.note || '' };
    s.name = res.entry.name;
    s.tags = [...(res.entry.tags || [])];
    s.view = 'saved';
    render();
    focusInCode(el.primary);
    return;
  }
  if (res?.code === 'DUPLICATE') {
    load();
    return;
  }
  errorState(res || { message: 'The save did not finish.', kind: 'other' }, 'save');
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
function seeInTrove() {
  const r = s.result;
  const id = r ? r.entry.id : s.dup.node.id;
  chrome.tabs.create({ url: `${SITE}/bookmarks/${encodeURIComponent(id)}${r ? '?new=1' : ''}` });
  window.close();
}

function primaryAction() {
  if (el.primary.getAttribute('aria-disabled') === 'true' && !(s.view === 'already')) return;
  switch (s.view) {
    case 'ready':
      save();
      break;
    case 'already':
      if (isDirty()) save();
      else seeInTrove();
      break;
    case 'saved':
      seeInTrove();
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
    case 'blocked':
      window.close();
      break;
    default:
  }
}

// ---- events -----------------------------------------------------------------

el.primary.addEventListener('click', () => {
  if (s.view === 'already') seeInTrove();
  else primaryAction();
});
el.secondary.addEventListener('click', () => {
  if (s.view === 'saved') closePopup();
  else if (s.view === 'already' && isDirty()) save();
});
el.settings.addEventListener('click', () => chrome.runtime.openOptionsPage());
el.close.addEventListener('click', () => window.close());
el.name.addEventListener('input', () => {
  s.name = el.name.value;
  renderActions();
  if (s.view === 'already') renderMessages();
});
el.tagInput.addEventListener('input', renderSuggest);
el.noteInput.addEventListener('input', () => {
  const had = hasNote();
  s.noteText = el.noteInput.value;
  if (had !== hasNote()) render();
});

document.addEventListener('pointerdown', () => { lastInput = 'pointer'; }, true);
document.addEventListener('keydown', (e) => {
  lastInput = 'key';
  if (e.key === 'Tab') document.body.classList.remove('quiet-focus');
}, true);

document.addEventListener('keydown', (e) => {
  const t = e.target;
  if (e.key === 'Escape') {
    if (t === el.tagInput && el.tagInput.value) {
      e.preventDefault();
      el.tagInput.value = '';
      renderSuggest();
      return;
    }
    if (t.id === 'folder-input') {
      e.preventDefault();
      s.addingFolder = false;
      render();
      return;
    }
    closePopup();
    return;
  }
  if (e.key !== 'Enter' || e.isComposing) return;
  const cmd = e.metaKey || e.ctrlKey;
  // In the note box Shift+Enter starts a new line; Enter saves like everywhere else.
  if (t === el.noteInput && e.shiftKey) return;
  if (!cmd && t === el.tagInput && el.tagInput.value.trim()) {
    e.preventDefault();
    addTag(el.tagInput.value);
    return;
  }
  if (!cmd && t.id === 'folder-input') {
    e.preventDefault();
    commitFolder(t.value);
    return;
  }
  // Enter on another button, chip or tag ✕ presses that control. Enter in the
  // name, on the page or on the primary button saves; ⌘/Ctrl + Enter always does.
  if (!cmd && t instanceof HTMLButtonElement && t !== el.primary) return;
  e.preventDefault();
  if (t.id === 'folder-input') commitFolder(t.value);
  if (t === el.tagInput && el.tagInput.value.trim()) addTag(el.tagInput.value);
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
  s.url = s.tab.url;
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
  // The tall picture is taken in the background while GitHub loads and the owner picks
  // the type, tags and folder; Save does not wait for it.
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
      try {
        s.tree = (await createClient(s.settings).load()).tree;
      } catch {}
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
