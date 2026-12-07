import { test } from 'node:test';
import assert from 'node:assert/strict';
import { displayNotes, layoutPins, longDate, roundPct, shortDate } from '../../src/lib/notes.js';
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

test('layoutPins: pins stay in the picture and close pins never cover each other', () => {
  const P = 28;
  const overlaps = (m) => {
    const v = [...m.values()];
    for (let i = 0; i < v.length; i += 1)
      for (let j = i + 1; j < v.length; j += 1)
        if (Math.abs(v[i].left - v[j].left) < P && Math.abs(v[i].top - v[j].top) < P) return true;
    return false;
  };
  // Ten pins on almost the same spot, on a phone-width picture.
  const ten = Array.from({ length: 10 }, (_, i) => ({ id: `n${i}`, x: 30 + i * 0.5, y: 20 + (i % 2) }));
  const m = layoutPins(ten, 358, 537, P);
  assert.equal(m.size, 10);
  assert.equal(overlaps(m), false);
  for (const p of m.values()) {
    assert.ok(p.left >= 0 && p.left <= 358 - P);
    assert.ok(p.top >= P && p.top <= 537);
  }
  // Pins near the edges are kept inside.
  const edge = layoutPins([{ id: 'a', x: 100, y: 0 }, { id: 'b', x: 99, y: 1 }], 300, 450, P);
  assert.equal(overlaps(edge), false);
  assert.equal(edge.get('a').left, 300 - P);
  assert.equal(edge.get('a').top, P);
  // Pins far apart stay on their own spots.
  const far = layoutPins([{ id: 'a', x: 10, y: 10 }, { id: 'b', x: 80, y: 80 }], 400, 600, P);
  assert.deepEqual(far.get('a'), { left: 40, top: 60 });
  assert.deepEqual(far.get('b'), { left: 320, top: 480 });
  assert.equal(layoutPins(ten, 0, 0).size, 0);
});
