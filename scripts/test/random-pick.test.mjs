import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tabs } from '../../src/data/references.js';
import { folderChildren, folderPath, tagSlug } from '../../src/lib/references.js';
import { PAGE_TYPES, bookmarksUnder, matches, pageTypeOf, tagCounts } from '../../src/lib/bookmarkFilters.js';
import { pickContext, pickHref, pickPool, pickRandom, pickSource, readPick, shownItems } from '../../src/lib/randomPick.js';

const tab = tabs.find((t) => t.id === 'bookmarks');
const filterOf = (types = [], tags = []) => ({ types, tags, sort: 'recent', order: [] });

// Every folder of the tab as an id path, the top included.
const allFolderIds = () => {
  const out = [[]];
  const visit = (node, ids) => {
    for (const f of folderChildren(node)) {
      out.push([...ids, f.id]);
      visit(f, [...ids, f.id]);
    }
  };
  visit(tab, []);
  return out;
};

// A seeded random, so a failure can be replayed.
const seeded = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

test('every pick from a filter belongs to that filter (each page type, each tag, each folder)', () => {
  const rand = seeded(7);
  const filters = [filterOf(), ...PAGE_TYPES.map(([id]) => filterOf([id])), ...tagCounts(bookmarksUnder(tab)).map((t) => filterOf([], [t.slug])), filterOf(['landing'], ['clean'])];
  let checked = 0;
  for (const folderIds of allFolderIds()) {
    for (const filter of filters) {
      const ctx = pickContext(tab, { folderIds, filter });
      const inFolder = new Set(bookmarksUnder(ctx.folder).map((it) => it.key));
      let last = null;
      for (let k = 0; k < 40; k += 1) {
        const it = pickRandom(ctx.pool, last, rand);
        if (!ctx.pool.length) {
          assert.equal(it, null);
          break;
        }
        assert.ok(matches(it, filter), `${it.name} (${pageTypeOf(it)}) is not in ${ctx.label}`);
        if (filter.types.length) assert.ok(filter.types.includes(pageTypeOf(it)));
        for (const t of filter.tags) assert.ok((it.tags || []).map(tagSlug).includes(t));
        assert.ok(inFolder.has(it.key), `${it.name} is outside ${ctx.label}`);
        last = it.key;
        checked += 1;
      }
    }
  }
  assert.ok(checked > 1000);
});

test('a pick from Landing is never an Other page (the mockup showed premotio)', () => {
  const ctx = pickContext(tab, { folderIds: [], filter: filterOf(['landing']) });
  assert.ok(ctx.pool.length > 1);
  assert.ok(ctx.pool.every((it) => pageTypeOf(it) === 'landing'));
  const rand = seeded(3);
  for (let k = 0; k < 500; k += 1) assert.equal(pageTypeOf(pickRandom(ctx.pool, null, rand)), 'landing');
});

test('the pool: every bookmark with no filter, the open folder’s alone, with a filter the grid’s list', () => {
  // No filter at the top: all bookmarks, the ones inside folders too.
  const all = pickContext(tab, { folderIds: [], filter: filterOf() });
  assert.equal(all.label, 'all bookmarks');
  assert.equal(all.pool.length, bookmarksUnder(tab).length);
  assert.ok(all.pool.some((it) => it.folderIds.length > 0));
  // A folder open: only that folder.
  for (const folder of folderChildren(tab)) {
    const ctx = pickContext(tab, { folderIds: [folder.id], filter: filterOf() });
    assert.ok(ctx.pool.length > 0);
    assert.ok(ctx.pool.every((it) => it.folderIds.includes(folder.id)));
  }
  // A filter on: exactly what the grid shows (matches at any depth, folders included).
  for (const f of [filterOf(['landing']), filterOf(['other']), ...tagCounts(bookmarksUnder(tab)).slice(0, 5).map((t) => filterOf([], [t.slug]))]) {
    assert.deepEqual(pickPool(tab, f).map((it) => it.key), shownItems(tab, f).map((it) => it.key));
  }
});

test('a no-filter pick can return a bookmark from inside a folder (Website Reference, Image Tools)', () => {
  const { pool } = pickContext(tab, { folderIds: [], filter: filterOf() });
  const rand = seeded(5);
  const seen = new Set();
  let last = null;
  for (let k = 0; k < 3000; k += 1) {
    const it = pickRandom(pool, last, rand);
    for (const id of it.folderIds) seen.add(id);
    last = it.key;
  }
  for (const folder of folderChildren(tab)) assert.ok(seen.has(folder.id), `no pick from ${folder.name}`);
  // And each folder bookmark is reachable: a random source pointing at its slot returns it.
  const inside = pool.filter((it) => it.folderIds.length > 0);
  for (const it of inside) {
    const at = pool.indexOf(it);
    assert.equal(pickRandom(pool, null, () => (at + 0.5) / pool.length).key, it.key);
  }
});

test('never the same bookmark twice in a row when more than one is there', () => {
  const pool = shownItems(tab, filterOf());
  const rand = seeded(11);
  let last = null;
  for (let k = 0; k < 2000; k += 1) {
    const it = pickRandom(pool, last, rand);
    assert.notEqual(it.key, last);
    last = it.key;
  }
  // Even a random source that always lands on the same spot moves on.
  const stuck = () => 0;
  assert.notEqual(pickRandom(pool, pool[0].key, stuck).key, pool[0].key);
  // With one bookmark there is nothing else to give; with none, nothing.
  assert.equal(pickRandom([pool[0]], pool[0].key).key, pool[0].key);
  assert.equal(pickRandom([], null), null);
  // A random value of 1 (never returned by Math.random, but safe) stays in range.
  assert.ok(pickRandom(pool, null, () => 1));
});

test('what a pick is from: "Landing", "all bookmarks", a folder, tags', () => {
  assert.equal(pickSource(filterOf(['landing'])), 'Landing');
  assert.equal(pickSource(filterOf()), 'all bookmarks');
  assert.equal(pickSource(filterOf(), 'Website Reference'), 'Website Reference');
  assert.equal(pickSource(filterOf(['landing', 'blog'])), 'Landing, Blog');
  assert.equal(pickSource(filterOf(['landing']), 'Website Reference'), 'Landing in Website Reference');
  assert.match(pickSource(filterOf(['landing'], ['clean'])), /^Landing · Clean$/i);
});

test('the pick address keeps the set, and reads back the same', () => {
  const item = { id: 'linear' };
  const href = pickHref(item, ['website-reference', 'x'], filterOf(['landing', 'blog'], ['clean']));
  assert.equal(href, '/bookmarks/linear?random=1&folder=website-reference/x&type=landing,blog&tags=clean');
  const back = readPick(href.split('?')[1]);
  assert.deepEqual(back.folderIds, ['website-reference', 'x']);
  assert.deepEqual(back.filter.types, ['landing', 'blog']);
  assert.deepEqual(back.filter.tags, ['clean']);
  assert.equal(pickHref(item, [], filterOf()), '/bookmarks/linear?random=1');
  assert.equal(readPick('?note=2'), null);
  assert.equal(readPick(''), null);
});

test('a pick context from an old link with a folder that is gone falls back to the deepest one that exists', () => {
  const f = folderChildren(tab)[0];
  const ctx = pickContext(tab, { folderIds: [f.id, 'gone'], filter: filterOf() });
  assert.deepEqual(ctx.folderIds, folderPath(tab, [f.id]).map((x) => x.id));
  assert.equal(ctx.label, f.name);
});
