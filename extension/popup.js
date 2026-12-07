import {
  canonicalTag,
  cleanUrl,
  findDuplicate,
  isSavableUrl,
  listFolders,
  listTags,
  planSave,
  suggestTags,
} from './lib/core.js';
import { createClient } from './lib/github.js';
import { screenshotToWebp } from './lib/image.js';
import { getSettings } from './lib/settings.js';

const $ = (id) => document.getElementById(id);
const els = {
  shot: $('shot'),
  shotImg: $('shot-img'),
  shotNote: $('shot-note'),
  url: $('url'),
  form: $('form'),
  name: $('name'),
  folder: $('folder'),
  tags: $('tags'),
  tagInput: $('tag-input'),
  suggest: $('suggest'),
  status: $('status'),
  branch: $('branch'),
  save: $('save'),
};

const state = {
  tab: null,
  webp: null, // Blob
  settings: null,
  client: null,
  base: null, // { commitSha, treeSha, tree }
  folders: [],
  knownTags: [],
  tags: [],
  blocked: true, // true while saving is not possible
  saving: false,
  saved: false,
};

// The public site (Vercel deploys it from main).
const SITE = 'https://trove-collection.vercel.app';

function setStatus(text, kind = '', ...links) {
  els.status.textContent = text;
  els.status.dataset.kind = kind;
  for (const link of links) {
    els.status.append(' ');
    const a = document.createElement('a');
    a.href = link.href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = link.text;
    els.status.append(a);
  }
}

function updateSave() {
  els.save.disabled = state.blocked || state.saving || state.saved || !state.webp || !els.name.value.trim();
  els.save.textContent = state.saving ? 'Saving…' : state.saved ? 'Saved' : 'Save';
}

// ---- Tags -----------------------------------------------------------------

function renderTags() {
  for (const chip of els.tags.querySelectorAll('.chip')) chip.remove();
  for (const tag of state.tags) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.textContent = tag;
    const x = document.createElement('button');
    x.type = 'button';
    x.textContent = '×';
    x.setAttribute('aria-label', `Remove ${tag}`);
    x.addEventListener('click', () => {
      state.tags = state.tags.filter((t) => t !== tag);
      renderTags();
      els.tagInput.focus();
    });
    chip.append(x);
    els.tags.insertBefore(chip, els.tagInput);
  }
  renderSuggest();
}

function addTag(raw) {
  const tag = canonicalTag(raw, state.knownTags);
  if (tag && !state.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) state.tags.push(tag);
  els.tagInput.value = '';
  renderTags();
}

function renderSuggest() {
  els.suggest.textContent = '';
  const q = els.tagInput.value.trim();
  const list = suggestTags(q, state.knownTags, state.tags, q ? 8 : 10);
  for (const tag of list) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = tag;
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => {
      addTag(tag);
      els.tagInput.focus();
    });
    els.suggest.append(b);
  }
  const exact = state.knownTags.some((k) => k.tag.toLowerCase() === q.toLowerCase());
  if (q && !exact) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'suggest__new';
    b.textContent = `+ New tag "${q}"`;
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => {
      addTag(q);
      els.tagInput.focus();
    });
    els.suggest.append(b);
  }
}

els.tags.addEventListener('click', (e) => {
  if (e.target === els.tags) els.tagInput.focus();
});
els.tagInput.addEventListener('input', renderSuggest);
els.tagInput.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ',') && els.tagInput.value.trim()) {
    e.preventDefault();
    addTag(els.tagInput.value);
  } else if (e.key === 'Enter') {
    e.preventDefault(); // an empty Enter in the tag field does not submit
  } else if (e.key === 'Backspace' && !els.tagInput.value && state.tags.length) {
    state.tags.pop();
    renderTags();
  }
});

// ---- Folders --------------------------------------------------------------

function renderFolders() {
  els.folder.textContent = '';
  state.folders.forEach((f, i) => {
    const o = document.createElement('option');
    o.value = String(i);
    o.textContent = f.depth > 1 ? `${'   '.repeat(f.depth - 1)}${f.label}` : f.label;
    els.folder.append(o);
  });
  els.folder.value = '0';
}

// ---- Loading --------------------------------------------------------------

async function activeTab() {
  // ?tab=<id> targets a given tab (used by the automated tests).
  const forced = Number(new URLSearchParams(location.search).get('tab'));
  if (forced) return chrome.tabs.get(forced);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function takeScreenshot(tab) {
  try {
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    state.webp = await screenshotToWebp(dataUrl);
    els.shotImg.src = URL.createObjectURL(state.webp);
    els.shotImg.hidden = false;
    els.shot.dataset.bytes = String(state.webp.size);
  } catch (err) {
    els.shotNote.textContent = `No screenshot: ${err.message || err}`;
  } finally {
    els.shot.removeAttribute('aria-busy');
    updateSave();
  }
}

async function loadTree() {
  const s = state.settings;
  els.branch.textContent = `${s.repo} · ${s.branch}`;
  if (!s.token) {
    setStatus('Add your GitHub token in Options to save.', 'warn');
    return;
  }
  setStatus('Loading folders…');
  try {
    state.client = createClient({ token: s.token, repo: s.repo, branch: s.branch });
    state.base = await state.client.load();
  } catch (err) {
    setStatus(err.message, 'error');
    return;
  }
  const tree = state.base.tree;
  state.folders = listFolders(tree);
  state.knownTags = listTags(tree);
  renderFolders();
  renderSuggest();
  const dup = findDuplicate(tree, state.tab.url);
  if (dup) {
    setStatus(`Already in Trove: ${[...dup.trail, dup.node.name].join(' / ')}. Not added again.`, 'warn');
    return;
  }
  setStatus('');
  state.blocked = false;
  updateSave();
}

async function init() {
  $('open-options').addEventListener('click', () => chrome.runtime.openOptionsPage());
  els.name.addEventListener('input', updateSave);

  state.tab = await activeTab();
  if (!state.tab || !isSavableUrl(state.tab.url)) {
    els.url.textContent = state.tab?.url || '';
    els.shotNote.textContent = 'Nothing to save here.';
    setStatus('Open a website (http or https) to save it.', 'warn');
    els.form.querySelectorAll('input, select').forEach((el) => (el.disabled = true));
    return;
  }
  els.url.textContent = cleanUrl(state.tab.url);
  els.url.title = state.tab.url;
  els.name.value = (state.tab.title || '').trim();
  state.settings = await getSettings();
  renderSuggest();
  await Promise.all([takeScreenshot(state.tab), loadTree()]);
  els.name.focus();
  els.name.select();
}

// ---- Saving ---------------------------------------------------------------

els.form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (els.save.disabled) return;
  if (els.tagInput.value.trim()) addTag(els.tagInput.value);
  const folder = state.folders[Number(els.folder.value)] || { path: [] };
  const name = els.name.value.trim();
  state.saving = true;
  updateSave();
  setStatus('Saving…');
  try {
    const bytes = new Uint8Array(await state.webp.arrayBuffer());
    const result = await state.client.save({
      base: state.base,
      webp: bytes,
      plan: (tree) => planSave({ tree, folderPath: folder.path, name, url: state.tab.url, tags: state.tags }),
      message: (entry) => `Bookmark: ${entry.name}\n\n${entry.url}\nSaved with the Trove extension.`,
    });
    state.saved = true;
    const where = folder.path.length ? folder.label : 'Bookmarks';
    const live = state.settings.branch === 'main' ? 'It shows on the site once Vercel rebuilds.' : `Saved on the "${state.settings.branch}" branch.`;
    const links = [{ href: `https://github.com/${state.settings.repo}/commit/${result.commitSha}`, text: 'View commit' }];
    if (state.settings.branch === 'main') {
      links.push({ href: `${SITE}/#${['bookmarks', ...folder.path].join('/')}`, text: 'See it in Trove' });
    }
    setStatus(`Saved to ${where}. ${live}`, 'ok', ...links);
  } catch (err) {
    setStatus(err.message || String(err), err.code === 'DUPLICATE' ? 'warn' : 'error');
    if (err.code === 'DUPLICATE') state.blocked = true;
  } finally {
    state.saving = false;
    updateSave();
  }
});

init().catch((err) => setStatus(err.message || String(err), 'error'));
