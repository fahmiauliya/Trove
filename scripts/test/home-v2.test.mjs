// Bookmarks v2 home: page numbers and the Submit window's checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PER_PAGE, clampPage, pageCount, pageItems, pageList, readPage, writePage } from '../../src/lib/pagination.js';
import { LINK_ERROR, NAME_ERROR, SUGGESTIONS_WIRED, checkLink, checkSuggestion, cleanSuggestion, hasErrors, sendSuggestion } from '../../src/lib/suggest.js';

test('12 bookmarks per page', () => {
  assert.equal(PER_PAGE, 12);
  assert.equal(pageCount(0), 1);
  assert.equal(pageCount(12), 1);
  assert.equal(pageCount(13), 2);
  assert.equal(pageCount(92), 8);
  const items = Array.from({ length: 30 }, (_, i) => i);
  assert.deepEqual(pageItems(items, 3), [24, 25, 26, 27, 28, 29]);
});

test('page numbers as in the design: 1 2 3 … 8, 1 … 6 7 8, 1 … 4 5 6 … 9', () => {
  assert.deepEqual(pageList(1, 8), [1, 2, 3, '…', 8]);
  assert.deepEqual(pageList(8, 8), [1, '…', 6, 7, 8]);
  assert.deepEqual(pageList(5, 9), [1, '…', 4, 5, 6, '…', 9]);
  assert.deepEqual(pageList(5, 8), [1, '…', 4, 5, 6, 7, 8]);
  assert.deepEqual(pageList(3, 8), [1, 2, 3, 4, '…', 8]);
  assert.deepEqual(pageList(1, 4), [1, 2, 3, 4]);
  assert.deepEqual(pageList(1, 1), [1]);
  // A gap of one page shows the page, not "…".
  assert.deepEqual(pageList(4, 6), [1, 2, 3, 4, 5, 6]);
});

test('the page in the URL: ?page=N, left out on page 1, clamped', () => {
  assert.equal(readPage('?page=3'), 3);
  assert.equal(readPage('?page=0'), 1);
  assert.equal(readPage('?page=x'), 1);
  assert.equal(readPage(''), 1);
  assert.equal(writePage('https://t.test/?type=landing#bookmarks', 2), 'https://t.test/?type=landing&page=2#bookmarks');
  assert.equal(writePage('https://t.test/?page=4#bookmarks', 1), 'https://t.test/#bookmarks');
  assert.equal(clampPage(9, 7), 7);
  assert.equal(clampPage(-2, 7), 1);
});

test('Submit: a link must be a full link', () => {
  assert.equal(checkLink('https://linear.app'), '');
  assert.equal(checkLink('http://example.com/path?q=1'), '');
  assert.equal(checkLink('  https://linear.app  '), '');
  for (const bad of ['', 'linear app', 'linear.app', 'https://linear', 'ftp://linear.app', 'https://linear .app', 'https://.app']) {
    assert.equal(checkLink(bad), LINK_ERROR, bad);
  }
  assert.equal(LINK_ERROR, 'Please add a full link, like https://linear.app');
});

test('Submit: name and link are needed, the note is optional', () => {
  assert.deepEqual(checkSuggestion({ name: 'Linear', link: 'https://linear.app' }), { name: '', link: '' });
  assert.equal(hasErrors(checkSuggestion({ name: 'Linear', link: 'https://linear.app', note: '' })), false);
  const e = checkSuggestion({ name: ' ', link: 'linear app' });
  assert.equal(e.name, NAME_ERROR);
  assert.equal(e.link, LINK_ERROR);
  assert.deepEqual(cleanSuggestion({ name: ' Linear ', link: ' https://linear.app ', note: ' Clean ' }), { name: 'Linear', link: 'https://linear.app', note: 'Clean' });
});

test('Submit: sending is not wired yet and sends nothing', async () => {
  assert.equal(SUGGESTIONS_WIRED, false);
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (...a) => {
    calls.push(a);
    return Promise.reject(new Error('no network in this test'));
  };
  const info = console.info;
  console.info = () => {};
  try {
    await sendSuggestion({ name: 'Linear', link: 'https://linear.app', note: '' });
  } finally {
    globalThis.fetch = realFetch;
    console.info = info;
  }
  assert.equal(calls.length, 0);
});
