// Notes on a bookmark (the site's bookmark page, /bookmarks/<id>).
//
// A note: { id, text, date: 'YYYY-MM-DD', x?, y? } in the bookmark's `notes` array in
// src/data/bookmarks.json. x and y are the spot on the tall picture, in % (one
// decimal); a note saved from this popup has none (the site lists it first, with a
// pen icon, and the owner can place it later).
//
// Two ways in:
//   - the popup's note box: withPopupNote() wraps the save plan so the new (or updated)
//     bookmark carries the note, in the same commit;
//   - the site: content script trove-page.js passes the page's note changes here
//     ({ type: 'notes-owner' } and { type: 'notes-write', op }). The token stays in the
//     extension; the page only learns whether one is set. Changes are accepted only
//     from the Trove site and a local dev server.

import { serializeTree, today } from './core.js';
import { createClient } from './github.js';
import { getSettings } from './settings.js';

export const NOTE_MAX = 280;
export const NOTE_ORIGINS = ['https://trove-collection.vercel.app', /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/];

export const allowedOrigin = (origin) => NOTE_ORIGINS.some((o) => (typeof o === 'string' ? o === origin : o.test(origin || '')));

const cleanText = (t) => String(t ?? '').replace(/\r\n?/g, '\n').trim().slice(0, NOTE_MAX);
const pct = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(Math.min(100, Math.max(0, n)) * 10) / 10 : null;
};
const noteId = () => `n${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 5)}`;

// A note as it is stored: only the known keys, in this order.
export function cleanNote(n, { date = today() } = {}) {
  const text = cleanText(n?.text);
  if (!text) return null;
  const out = { id: typeof n.id === 'string' && /^[\w-]{1,40}$/.test(n.id) ? n.id : noteId(), text, date: /^\d{4}-\d{2}-\d{2}$/.test(n?.date || '') ? n.date : date };
  const x = pct(n?.x);
  const y = pct(n?.y);
  if (x != null && y != null) {
    out.x = x;
    out.y = y;
  }
  return out;
}

// The bookmark with this id, and the folder path to it.
export function findById(tree, id, path = []) {
  for (const node of tree || []) {
    if (node.type === 'folder') {
      const hit = findById(node.children, id, [...path, node.id]);
      if (hit) return hit;
    } else if (node.type === 'bookmark' && node.id === id) return { node, path };
  }
  return null;
}

// One change from the site, applied to a copy of the tree. Returns { tree, node, folderPath, summary }.
//   { action: 'add', bookmarkId, note }
//   { action: 'edit', bookmarkId, noteId, text?, x?, y? }
//   { action: 'delete', bookmarkId, noteId }
export function applyNoteChange(tree, op) {
  const next = structuredClone(tree);
  const hit = findById(next, op?.bookmarkId);
  if (!hit) throw Object.assign(new Error('That bookmark is not in Trove (yet).'), { kind: 'notfound' });
  const { node } = hit;
  const notes = Array.isArray(node.notes) ? node.notes : [];
  let summary;
  if (op.action === 'add') {
    const note = cleanNote(op.note);
    if (!note) throw Object.assign(new Error('The note is empty.'), { kind: 'other' });
    // Saving twice (a retry after the answer was lost) adds it once.
    if (!notes.some((n) => n.id === note.id)) notes.push(note);
    summary = 'Note added';
  } else if (op.action === 'edit') {
    const i = notes.findIndex((n) => n.id === op.noteId);
    if (i < 0) throw Object.assign(new Error('That note is no longer there.'), { kind: 'notfound' });
    const merged = { ...notes[i] };
    if (op.text != null) merged.text = op.text;
    if (op.x != null && op.y != null) {
      merged.x = op.x;
      merged.y = op.y;
    }
    const clean = cleanNote(merged, { date: notes[i].date });
    if (!clean) throw Object.assign(new Error('The note is empty.'), { kind: 'other' });
    notes[i] = { ...clean, id: notes[i].id };
    summary = op.text != null ? 'Note edited' : 'Note placed';
  } else if (op.action === 'delete') {
    const i = notes.findIndex((n) => n.id === op.noteId);
    if (i >= 0) notes.splice(i, 1);
    summary = 'Note deleted';
  } else throw Object.assign(new Error('Unknown note change.'), { kind: 'other' });
  if (notes.length) node.notes = notes;
  else delete node.notes;
  return { tree: next, node, folderPath: hit.path, summary };
}

// A save plan for client.save() from one change.
export const planNoteChange = (op) => (tree) => {
  const r = applyNoteChange(tree, op);
  return { entry: r.node, folderPath: r.folderPath, json: serializeTree(r.tree), previewPath: null, tallPath: null, summary: r.summary };
};

// The popup's note box: the saved (or updated) bookmark gets the note too, without a
// spot. Wraps a planSave / planUpdate plan; a blank note leaves it as it was.
export function withPopupNote(plan, text, date = today()) {
  const note = cleanNote({ text, date });
  if (!note) return plan;
  return (tree) => {
    const p = plan(tree);
    const next = JSON.parse(p.json);
    const hit = findById(next, p.entry.id);
    if (!hit) return p;
    hit.node.notes = [...(Array.isArray(hit.node.notes) ? hit.node.notes : []), note];
    return { ...p, entry: hit.node, json: serializeTree(next) };
  };
}

// ---- messages from the content script --------------------------------------------

async function commitNoteChange(op) {
  const settings = await getSettings();
  if (!settings.token) return { ok: false, message: 'Save to Trove has no GitHub token.', kind: 'token' };
  const client = createClient(settings);
  let summary = 'Note';
  const plan = planNoteChange(op);
  const res = await client.save({
    plan: (tree) => {
      const p = plan(tree);
      summary = p.summary;
      return p;
    },
    webp: null,
    message: (entry) => `${summary}: ${entry.name}\n\n${entry.url}\nFrom the bookmark page, with the Trove extension.`,
  });
  return { ok: true, commitSha: res.commitSha };
}

export function onNotesMessage(msg, sender, reply) {
  if (msg?.type !== 'notes-owner' && msg?.type !== 'notes-write') return false;
  let origin = '';
  try {
    origin = sender?.origin || new URL(sender?.url || '').origin;
  } catch {
    origin = '';
  }
  if (!sender?.tab || !allowedOrigin(origin)) {
    reply({ ok: false, owner: false, message: 'Not the Trove site.' });
    return false;
  }
  if (msg.type === 'notes-owner') {
    getSettings()
      .then((s) => reply({ owner: Boolean(s.token) }))
      .catch(() => reply({ owner: false }));
    return true;
  }
  commitNoteChange(msg.op)
    .then(reply)
    .catch((err) => reply({ ok: false, message: err.message || String(err), kind: err.kind || 'other' }));
  return true;
}

// background.js calls this once.
export function listenForNotes() {
  chrome.runtime.onMessage.addListener(onNotesMessage);
}
