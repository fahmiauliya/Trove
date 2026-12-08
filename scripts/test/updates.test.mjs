// What's new: the data file (src/data/updates.json) and its helpers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import data from '../../src/data/updates.json' with { type: 'json' };
import { KINDS, entries, entryBookmarks, entryComponents, entryPath, formatDate, listPath, parseUpdatesPath, readKind, sortEntries } from '../../src/lib/updates.js';

const pub = (src) => fileURLToPath(new URL(`../../public${src}`, import.meta.url));

test('every entry is complete and points at real things', () => {
  const ids = new Set();
  for (const e of data) {
    assert.match(e.id, /^[a-z0-9-]+$/, `id ${e.id}`);
    assert.ok(!ids.has(e.id), `duplicate id ${e.id}`);
    ids.add(e.id);
    assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/, `${e.id}: date`);
    assert.ok(!Number.isNaN(Date.parse(e.date)), `${e.id}: real date`);
    assert.ok(KINDS.some(([k]) => k === e.kind), `${e.id}: kind ${e.kind}`);
    assert.ok(e.title?.trim() && e.text?.trim(), `${e.id}: title and text`);
    for (const p of e.pictures || []) {
      assert.ok(existsSync(pub(p.src)), `${e.id}: ${p.src} exists`);
      assert.ok(p.w > 0 && p.h > 0 && p.alt, `${e.id}: ${p.src} has w, h and alt`);
    }
    assert.equal(entryBookmarks(e).length, (e.bookmarks || []).length, `${e.id}: every bookmark id is in bookmarks.json`);
    assert.equal(entryComponents(e).length, (e.components || []).length, `${e.id}: every component name is in references.js`);
    for (const { src } of [...entryBookmarks(e), ...entryComponents(e)]) assert.ok(src && existsSync(pub(src)), `${e.id}: ${src} exists`);
    if (e.link) assert.ok(e.link.label && (e.link.action === 'search' || /^#[a-z-]+/.test(e.link.to || '')), `${e.id}: link`);
  }
});

test('newest first; the same date keeps the file order', () => {
  const list = sortEntries([
    { id: 'a', date: '2026-12-01' },
    { id: 'b', date: '2026-12-08' },
    { id: 'c', date: '2026-12-08' },
    { id: 'd', date: '2026-10-24' },
  ]);
  assert.deepEqual(list.map((e) => e.id), ['b', 'c', 'a', 'd']);
  const real = entries();
  for (let i = 1; i < real.length; i += 1) assert.ok(real[i - 1].date >= real[i].date);
});

test('bookmark entries use the names from the data', () => {
  const e = data.find((x) => x.bookmarks?.includes('premotio'));
  assert.equal(entryBookmarks(e)[0].item.name, 'premotio');
});

test('addresses and dates', () => {
  assert.deepEqual(parseUpdatesPath('/whats-new'), { id: null });
  assert.deepEqual(parseUpdatesPath('/whats-new/'), { id: null });
  assert.deepEqual(parseUpdatesPath('/whats-new/lighter-search'), { id: 'lighter-search' });
  assert.equal(parseUpdatesPath('/bookmarks/x'), null);
  assert.equal(parseUpdatesPath('/whats-new/a/b'), null);
  assert.equal(entryPath('lighter-search'), '/whats-new/lighter-search');
  assert.equal(listPath('site'), '/whats-new?kind=site');
  assert.equal(listPath(null), '/whats-new');
  assert.equal(readKind('?kind=open-source'), 'open-source');
  assert.equal(readKind('?kind=nope'), null);
  assert.equal(formatDate('2026-12-08'), 'Dec 8, 2026');
  assert.equal(formatDate('2026-10-24'), 'Oct 24, 2026');
});
