// The commit logic against an in-memory GitHub: one commit per save holding the
// preview and the JSON, a retry when the branch moves, and clear errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, fromBase64, COMMIT_IDENTITY } from '../lib/github.js';
import { planSave, BOOKMARKS_PATH } from '../lib/core.js';
import { fakeGitHub, fileText, TOKEN } from './fake-github.mjs';

const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);
const plan = (url, extra = {}) => (tree) => planSave({ tree, name: 'Linear', url, tags: ['Clean'], added: '2026-12-07', ...extra });
const message = (e) => `Bookmark: ${e.name}`;

test('a save is one commit with the preview and the JSON on the chosen branch', async () => {
  const gh = fakeGitHub();
  const client = createClient({ token: TOKEN, branch: 'bookmark-test', fetch: gh.fetch });
  const before = gh.refs.get('bookmark-test');
  const res = await client.save({ plan: plan('https://linear.app'), webp, message });

  const head = gh.refs.get('bookmark-test');
  assert.equal(head, res.commitSha);
  assert.deepEqual(gh.commits.get(head).parents, [before]);
  assert.equal(gh.commits.get(head).message, 'Bookmark: Linear');
  const tree = gh.trees.get(gh.commits.get(head).tree);
  assert.deepEqual(Object.keys(tree.entries).sort(), [BOOKMARKS_PATH, 'public/previews/linear-app.webp'].sort());

  const img = gh.blobs.get(gh.fileAt(head, 'public/previews/linear-app.webp'));
  assert.equal(img.encoding, 'base64');
  assert.deepEqual([...Buffer.from(img.content, 'base64')], [...webp]);
  const json = JSON.parse(gh.blobs.get(gh.fileAt(head, BOOKMARKS_PATH)).content);
  assert.deepEqual(json.at(-1), { type: 'bookmark', id: 'linear', name: 'Linear', url: 'https://linear.app', tags: ['Clean'], added: '2026-12-07' });

  // One ref update only, and the token never leaves the Authorization header.
  assert.equal(gh.calls.filter((c) => c.method === 'PATCH').length, 1);
  // The commit is authored and committed as Fahmi Auliya with the noreply email, never the token owner's profile.
  const commitCall = gh.calls.find((c) => c.method === 'POST' && c.path === '/git/commits');
  const payload = JSON.parse(commitCall.body);
  const me = { name: 'Fahmi Auliya', email: '219526211+fahmiauliya@users.noreply.github.com' };
  assert.deepEqual(payload.author, me);
  assert.deepEqual(payload.committer, me);
  assert.deepEqual(COMMIT_IDENTITY, me);
  // GitHub updates a branch only at /git/refs/heads/… (plural): the singular path 404s.
  assert.deepEqual(gh.calls.filter((c) => c.method === 'PATCH').map((c) => c.path), ['/git/refs/heads/bookmark-test']);
  for (const c of gh.calls) assert.ok(!String(c.body || '').includes(TOKEN));
});

test('saving the same site twice is refused the second time', async () => {
  const gh = fakeGitHub();
  const client = createClient({ token: TOKEN, branch: 'bookmark-test', fetch: gh.fetch });
  await client.save({ plan: plan('https://linear.app'), webp, message });
  const head = gh.refs.get('bookmark-test');
  await assert.rejects(client.save({ plan: plan('https://www.linear.app/'), webp, message }), (e) => e.code === 'DUPLICATE');
  assert.equal(gh.refs.get('bookmark-test'), head);
});

test('if the branch moves mid-save it reloads and commits on top', async () => {
  const gh = fakeGitHub({ moveOnce: true });
  const client = createClient({ token: TOKEN, branch: 'bookmark-test', fetch: gh.fetch });
  const res = await client.save({ plan: plan('https://linear.app'), webp, message });
  const parent = gh.commits.get(res.commitSha).parents[0];
  assert.equal(gh.commits.get(parent).message, 'other');
  assert.equal(gh.calls.filter((c) => c.method === 'PATCH').length, 2);
});

test('load reads the tree from the branch', async () => {
  const gh = fakeGitHub();
  const { tree } = await createClient({ token: TOKEN, branch: 'bookmark-test', fetch: gh.fetch }).load();
  assert.deepEqual(tree, JSON.parse(fileText));
  assert.ok(fromBase64(Buffer.from('é·✓').toString('base64')) === 'é·✓');
});

test('missing or wrong tokens and missing repos or branches give clear messages', async () => {
  assert.throws(() => createClient({ token: '' }), /No GitHub token yet/);
  const gh = fakeGitHub();
  const wrong = createClient({ token: 'github_pat_wrong', branch: 'bookmark-test', fetch: gh.fetch });
  await assert.rejects(wrong.load(), (e) => e.status === 401 && /rejected the token/.test(e.message) && !e.message.includes('github_pat'));
  const noBranch = createClient({ token: TOKEN, branch: 'nope', fetch: gh.fetch });
  await assert.rejects(noBranch.load(), (e) => e.kind === 'branch' && /Branch "nope" was not found/.test(e.message));
  const forbidden = createClient({ token: TOKEN, fetch: fakeGitHub({ status: { all: 403 } }).fetch });
  await assert.rejects(forbidden.load(), (e) => e.status === 403 && /Contents: Read and write/.test(e.message));
  const missing = createClient({ token: TOKEN, fetch: fakeGitHub({ status: { all: 404 } }).fetch });
  await assert.rejects(missing.check(), (e) => e.status === 404 && /not found with this token/.test(e.message));
  const offline = createClient({ token: TOKEN, fetch: async () => { throw new TypeError('Failed to fetch'); } });
  await assert.rejects(offline.load(), /Could not reach GitHub/);
});

test('an update without a new screenshot commits only the JSON', async () => {
  const gh = fakeGitHub();
  const client = createClient({ token: TOKEN, branch: 'bookmark-test', fetch: gh.fetch });
  const { planUpdate } = await import('../lib/core.js');
  const res = await client.save({ plan: (tree) => planUpdate({ tree, url: 'https://phantom.com', name: 'Phantom', tags: ['Wallet'] }), webp: null, message });
  const tree = gh.trees.get(gh.commits.get(res.commitSha).tree);
  assert.deepEqual(Object.keys(tree.entries), [BOOKMARKS_PATH]);
  assert.equal(await client.readBase64(res.commitSha, 'public/previews/nothing.webp'), null);
});

test('check reports what the token can see', async () => {
  const info = await createClient({ token: TOKEN, branch: 'bookmark-test', fetch: fakeGitHub().fetch }).check();
  assert.equal(info.fullName, 'fahmiauliya/Trove');
  assert.ok(info.bookmarks > 80 && info.folders === 2);
});
