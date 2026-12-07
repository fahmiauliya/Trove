import { test } from 'node:test';
import assert from 'node:assert/strict';
import { displayNotes, longDate, roundPct, shortDate } from '../../src/lib/notes.js';
import { bookmarkPath, findBookmark, parseBookmarkPath } from '../../src/lib/bookmarkRoute.js';

test('displayNotes: notes from the extension first with no number, then pins 1, 2, 3', () => {
  const list = displayNotes([
    { id: 'a', text: 'one', x: 1, y: 1 },
    { id: 'p', text: 'from the popup' },
    { id: 'b', text: 'two', x: 2, y: 2 },
    { id: 'e', text: '   ' },
  ]);
  assert.deepEqual(list.map((n) => [n.id, n.num]), [['p', null], ['a', 1], ['b', 2]]);
  assert.deepEqual(displayNotes(undefined), []);
});

test('dates and spots', () => {
  assert.equal(shortDate('2026-12-05'), 'Dec 5');
  assert.equal(longDate('2026-12-05'), 'Dec 5, 2026');
  assert.equal(shortDate(''), '');
  assert.equal(roundPct(12.349), 12.3);
  assert.equal(roundPct(-4), 0);
});

test('bookmark links: /bookmarks/<id>, ?note=', () => {
  assert.equal(bookmarkPath('linear'), '/bookmarks/linear');
  assert.equal(bookmarkPath('linear', 2), '/bookmarks/linear?note=2');
  assert.equal(parseBookmarkPath('/bookmarks/linear'), 'linear');
  assert.equal(parseBookmarkPath('/bookmarks/linear/'), 'linear');
  assert.equal(parseBookmarkPath('/bookmarks'), null);
  assert.equal(parseBookmarkPath('/'), null);
  assert.equal(findBookmark('linear')?.name, 'Linear');
  assert.equal(findBookmark('not-a-bookmark'), null);
});
