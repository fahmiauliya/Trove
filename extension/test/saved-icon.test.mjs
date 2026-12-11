import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { addSaved, applyIcon, iconState, isSavedUrl, PLAIN_ICON, readSaved, SAVED_ICON, SAVED_KEY, SAVED_TITLE, savedUrls, withSavedUrl } from '../lib/saved-icon.js';

const tree = [
  { type: 'folder', id: 'refs', name: 'Website Reference', children: [{ type: 'bookmark', id: 'trae', name: 'Trae', url: 'https://www.trae.ai/' }] },
  { type: 'bookmark', id: 'linear', name: 'Linear', url: 'https://linear.app' },
  { type: 'bookmark', id: 'dupe', name: 'Linear again', url: 'https://linear.app/#top' },
];

test('savedUrls: every bookmark, normalised, sorted, once', () => {
  assert.deepEqual(savedUrls(tree), ['linear.app', 'trae.ai']);
  assert.deepEqual(savedUrls([]), []);
});

test('isSavedUrl: matched the way Already saved is (no #, no utm_, no www, no trailing slash)', () => {
  const list = savedUrls(tree);
  assert.equal(isSavedUrl(list, 'https://linear.app/?utm_source=x#features'), true);
  assert.equal(isSavedUrl(list, 'http://trae.ai'), true);
  assert.equal(isSavedUrl(list, 'https://linear.app/method'), false);
  assert.equal(isSavedUrl(list, 'chrome://newtab'), false, 'not a web page: never checked');
  assert.equal(isSavedUrl(null, 'https://linear.app'), false);
});

test('withSavedUrl adds a page once', () => {
  const list = withSavedUrl(['linear.app'], 'https://stripe.com/');
  assert.deepEqual(list, ['linear.app', 'stripe.com']);
  assert.deepEqual(withSavedUrl(list, 'https://www.stripe.com'), list);
});

test('iconState: the check icon and "Saved to Trove", or the plain icon', () => {
  assert.deepEqual(iconState(true), { path: SAVED_ICON, title: SAVED_TITLE, saved: true });
  assert.deepEqual(iconState(false), { path: PLAIN_ICON, title: null, saved: false });
  assert.equal(SAVED_TITLE, 'Saved to Trove');
  for (const p of [...Object.values(SAVED_ICON), ...Object.values(PLAIN_ICON)]) assert.ok(existsSync(new URL(`../${p}`, import.meta.url)), `${p} exists`);
});

test('applyIcon sets the tab’s icon and tooltip; unsaved goes back to the extension’s title', async () => {
  const calls = [];
  const action = {
    setIcon: async (o) => calls.push(['icon', o]),
    setTitle: async (o) => calls.push(['title', o]),
    getTitle: async () => 'Save to Trove',
  };
  await applyIcon(action, 7, true);
  assert.deepEqual(calls, [['icon', { tabId: 7, path: { ...SAVED_ICON } }], ['title', { tabId: 7, title: 'Saved to Trove' }]]);
  calls.length = 0;
  await applyIcon(action, 7, false);
  assert.deepEqual(calls, [['icon', { tabId: 7, path: { ...PLAIN_ICON } }], ['title', { tabId: 7, title: 'Save to Trove' }]]);
});

test('the saved list in storage: read (empty or bad → []) and add', async () => {
  const data = {};
  const store = { get: async (d) => ({ ...d, ...data }), set: async (o) => Object.assign(data, o) };
  assert.deepEqual(await readSaved(store), []);
  await addSaved(store, 'https://linear.app/');
  await addSaved(store, 'https://linear.app');
  assert.deepEqual(data[SAVED_KEY], ['linear.app']);
  data[SAVED_KEY] = 'oops';
  assert.deepEqual(await readSaved(store), []);
});
