import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  cleanUrl,
  findDuplicate,
  getSlug,
  listFolders,
  listTags,
  normalizeUrl,
  planSave,
  canonicalTag,
  suggestTags,
  today,
} from '../lib/core.js';
import { getSlug as siteSlug } from '../../src/lib/references.js';
import { coverCrop } from '../lib/image.js';

const fileText = readFileSync(new URL('../../src/data/bookmarks.json', import.meta.url), 'utf8');
const tree = JSON.parse(fileText);

test('slug matches the site and the README example', () => {
  assert.equal(getSlug('https://www.awwwards.com'), 'awwwards-com');
  for (const url of ['https://week.wild.plus/athens-26', 'https://www.toools.design/free-open-source-icon-libraries', 'http://A.b/C?d=1#e']) {
    assert.equal(getSlug(url), siteSlug(url));
  }
});

test('normalised URLs ignore scheme, www, trailing slash, hash and tracking params', () => {
  const a = normalizeUrl('https://www.Example.com/path/?b=2&a=1&utm_source=x#top');
  assert.equal(a, 'example.com/path?a=1&b=2');
  assert.equal(normalizeUrl('http://example.com/path?a=1&b=2'), a);
  assert.notEqual(normalizeUrl('https://example.com/other'), a);
});

test('cleanUrl drops tracking and the bare trailing slash only', () => {
  assert.equal(cleanUrl('https://saaspo.com/?utm_source=x'), 'https://saaspo.com');
  assert.equal(cleanUrl('https://a.com/docs/?ref_src=tw#x'), 'https://a.com/docs/');
  assert.equal(cleanUrl('https://a.com/?q=1'), 'https://a.com/?q=1');
});

test('duplicates are found anywhere in the local tree', () => {
  const top = findDuplicate(tree, 'https://phantom.com/');
  assert.equal(top.node.id, 'phantom');
  assert.deepEqual(top.trail, []);
  const nested = findDuplicate(tree, 'http://gsap.com/?utm_campaign=x');
  assert.equal(nested.node.id, 'gsap');
  assert.deepEqual(nested.trail, ['Website Reference']);
  assert.equal(findDuplicate(tree, 'https://not-in-trove.example'), null);
  assert.throws(() => planSave({ tree, name: 'Phantom', url: 'https://www.phantom.com' }), (e) => e.code === 'DUPLICATE' && /Already in Trove: Phantom/.test(e.message));
});

test('folders and tags come from the tree', () => {
  const folders = listFolders(tree);
  assert.deepEqual(folders[0].path, []);
  assert.ok(folders.some((f) => f.path.join('/') === 'website-reference' && f.label === 'Website Reference'));
  const tags = listTags(tree);
  assert.ok(tags.length > 10);
  assert.ok(tags[0].count >= tags[1].count);
  assert.equal(canonicalTag('scroll TRIGGER', tags), 'Scroll trigger');
  assert.equal(canonicalTag('  Brand new  ', tags), 'Brand new');
  assert.ok(suggestTags('scr', tags).includes('Scroll trigger'));
  assert.ok(!suggestTags('scr', tags, ['Scroll trigger']).includes('Scroll trigger'));
});

test('a save plan appends one entry and keeps the rest of the file byte for byte', () => {
  const plan = planSave({ tree, name: '  Linear  ', url: 'https://linear.app/?utm_source=x', tags: ['Clean', 'clean', ''], added: '2026-12-07' });
  assert.deepEqual(plan.entry, { type: 'bookmark', id: 'linear', name: 'Linear', url: 'https://linear.app', tags: ['Clean', 'clean'], added: '2026-12-07' });
  assert.equal(plan.previewPath, 'public/previews/linear-app.webp');
  const next = JSON.parse(plan.json);
  assert.equal(next.length, tree.length + 1);
  assert.deepEqual(next.at(-1), plan.entry);
  // Everything before the new entry is unchanged text.
  const before = fileText.trimEnd().replace(/\n\]$/, '');
  assert.ok(plan.json.startsWith(before));
  assert.ok(plan.json.endsWith('\n'));
});

test('a save into a folder gets an id unique inside that folder', () => {
  const plan = planSave({ tree, folderPath: ['website-reference'], name: 'GSAP', url: 'https://gsap.com/docs/v3/', added: '2026-12-07' });
  assert.equal(plan.entry.id, 'gsap-2');
  const next = JSON.parse(plan.json);
  const folder = next.find((n) => n.id === 'website-reference');
  assert.deepEqual(folder.children.at(-1), plan.entry);
  assert.equal(next.length, tree.length);
  assert.throws(() => planSave({ tree, folderPath: ['gone'], name: 'X', url: 'https://x.example' }), /folder no longer exists/);
  assert.throws(() => planSave({ tree, name: 'X', url: 'chrome://settings' }), /http and https/);
});

test('today is a local YYYY-MM-DD', () => {
  assert.equal(today(new Date(2026, 11, 7, 23, 59)), '2026-12-07');
});

test('screenshots crop to 16:10 from the top', () => {
  assert.deepEqual(coverCrop(1280, 800), { sx: 0, sy: 0, sw: 1280, sh: 800 });
  assert.deepEqual(coverCrop(2560, 1300), { sx: 240, sy: 0, sw: 2080, sh: 1300 });
  assert.deepEqual(coverCrop(1000, 1400), { sx: 0, sy: 0, sw: 1000, sh: 625 });
});
