import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allowedOrigin, applyNoteChange, cleanNote, findById, onNotesMessage, planNoteChange, withPopupNote } from '../lib/notes.js';
import { planSave } from '../lib/core.js';

const tree = () => [
  { type: 'folder', id: 'refs', name: 'Website Reference', children: [{ type: 'bookmark', id: 'trae', name: 'Trae', url: 'https://trae.ai', tags: ['AI tool'] }] },
  { type: 'bookmark', id: 'linear', name: 'Linear', url: 'https://linear.app', notes: [{ id: 'a1', text: 'Nav', date: '2026-12-05', x: 3, y: 3.4 }] },
];

test('cleanNote: trims, caps at 280, rounds the spot and drops unknown keys', () => {
  const n = cleanNote({ id: 'x1', text: `  ${'a'.repeat(300)}  `, date: '2026-12-07', x: 12.345, y: 140, evil: '<script>' });
  assert.equal(n.text.length, 280);
  assert.deepEqual(Object.keys(n), ['id', 'text', 'date', 'x', 'y']);
  assert.equal(n.x, 12.3);
  assert.equal(n.y, 100);
  assert.equal(cleanNote({ text: '   ' }), null);
  const pen = cleanNote({ text: 'From the popup' }, { date: '2026-12-01' });
  assert.equal(pen.date, '2026-12-01');
  assert.ok(!('x' in pen) && !('y' in pen), 'a note without a spot has no x/y');
  assert.match(pen.id, /^n/);
});

test('applyNoteChange: add, edit text, place, delete; the input tree is untouched', () => {
  const t = tree();
  const added = applyNoteChange(t, { action: 'add', bookmarkId: 'trae', note: { id: 'b2', text: 'Big CTA', date: '2026-12-06', x: 78, y: 34 } });
  assert.deepEqual(findById(added.tree, 'trae').node.notes, [{ id: 'b2', text: 'Big CTA', date: '2026-12-06', x: 78, y: 34 }]);
  assert.deepEqual(added.folderPath, ['refs']);
  assert.ok(!t[0].children[0].notes, 'the original tree is not changed');
  // Adding the same note again (a retry) keeps one.
  const twice = applyNoteChange(added.tree, { action: 'add', bookmarkId: 'trae', note: { id: 'b2', text: 'Big CTA', x: 78, y: 34 } });
  assert.equal(findById(twice.tree, 'trae').node.notes.length, 1);

  const edited = applyNoteChange(t, { action: 'edit', bookmarkId: 'linear', noteId: 'a1', text: 'Nav: logo left' });
  assert.deepEqual(findById(edited.tree, 'linear').node.notes[0], { id: 'a1', text: 'Nav: logo left', date: '2026-12-05', x: 3, y: 3.4 });
  assert.equal(edited.summary, 'Note edited');
  const placed = applyNoteChange(t, { action: 'edit', bookmarkId: 'linear', noteId: 'a1', x: 50, y: 60 });
  assert.equal(findById(placed.tree, 'linear').node.notes[0].x, 50);
  assert.equal(placed.summary, 'Note placed');

  const deleted = applyNoteChange(t, { action: 'delete', bookmarkId: 'linear', noteId: 'a1' });
  assert.ok(!('notes' in findById(deleted.tree, 'linear').node), 'no empty notes array is left behind');
  assert.throws(() => applyNoteChange(t, { action: 'add', bookmarkId: 'nope', note: { text: 'x' } }), /not in Trove/);
  assert.throws(() => applyNoteChange(t, { action: 'edit', bookmarkId: 'linear', noteId: 'zz', text: 'x' }), /no longer there/);
  assert.throws(() => applyNoteChange(t, { action: 'add', bookmarkId: 'linear', note: { text: ' ' } }), /empty/);
});

test('planNoteChange: the file text as the repo keeps it', () => {
  const p = planNoteChange({ action: 'delete', bookmarkId: 'linear', noteId: 'a1' })(tree());
  assert.ok(p.json.endsWith('\n') && p.json.includes('\n  {'));
  assert.equal(p.entry.id, 'linear');
  assert.equal(p.previewPath, null);
});

test('withPopupNote: the new bookmark carries the note without a spot; a blank note changes nothing', () => {
  const base = (t) => planSave({ tree: t, folderPath: ['refs'], name: 'Active Theory', url: 'https://activetheory.net/work', tags: ['3D'], added: '2026-12-07' });
  const p = withPopupNote(base, 'The pixel world map.\nFeels alive.', '2026-12-07')(tree());
  const saved = findById(JSON.parse(p.json), p.entry.id).node;
  assert.equal(saved.notes.length, 1);
  assert.equal(saved.notes[0].text, 'The pixel world map.\nFeels alive.');
  assert.equal(saved.notes[0].date, '2026-12-07');
  assert.ok(!('x' in saved.notes[0]));
  assert.deepEqual(p.entry.notes, saved.notes);
  assert.equal(withPopupNote(base, '   '), base);
  assert.equal(withPopupNote(base, undefined), base);
});

test('only the Trove site and a local dev server may ask', () => {
  assert.ok(allowedOrigin('https://trove-collection.vercel.app'));
  assert.ok(allowedOrigin('http://127.0.0.1:5194'));
  assert.ok(allowedOrigin('http://localhost:5173'));
  assert.ok(!allowedOrigin('https://trove-collection.vercel.app.evil.com'));
  assert.ok(!allowedOrigin('https://evil.vercel.app'));
  assert.ok(!allowedOrigin('http://127.0.0.1.evil.com'));
  let answer = null;
  const handled = onNotesMessage({ type: 'notes-write', op: {} }, { tab: { id: 1 }, url: 'https://example.com/x' }, (r) => { answer = r; });
  assert.equal(handled, false);
  assert.equal(answer.ok, false);
  assert.equal(onNotesMessage({ type: 'save' }, {}, () => {}), false, 'other messages are left to background.js');
});
