// Where settings come from: extension/config.local.json wins over the options page.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { getSettings, loadConfigFile, parseConfig, DEFAULTS } from '../lib/settings.js';

// Dummy values only: never a real token.
const FILE_TOKEN = 'github_pat_TESTONLY_from_file';
const STORED_TOKEN = 'github_pat_TESTONLY_from_options';
let stored = {};

beforeEach(() => {
  stored = {};
  globalThis.chrome = {
    storage: { local: { get: async (defaults) => ({ ...defaults, ...stored }) } },
    runtime: { getURL: (p) => `chrome-extension://test/${p}` },
  };
});

const fileFetch = (body, status = 200) => async (url) => {
  assert.equal(url, 'chrome-extension://test/config.local.json');
  return { ok: status === 200, status, text: async () => body };
};
const missing = async () => {
  throw new TypeError('Failed to fetch'); // what Chrome does for a file that isn't there
};

test('file present: its token, repo and branch are used', async () => {
  const s = await getSettings({ fetch: fileFetch(JSON.stringify({ token: FILE_TOKEN, repo: 'fahmiauliya/Trove', branch: 'bookmark-test' })) });
  assert.deepEqual(s, { token: FILE_TOKEN, repo: 'fahmiauliya/Trove', branch: 'bookmark-test', source: 'file', fromFile: ['token', 'repo', 'branch'] });
});

test('file missing: the options page values are used, then the defaults', async () => {
  let s = await getSettings({ fetch: missing });
  assert.deepEqual(s, { ...DEFAULTS, source: '', fromFile: [] });
  assert.equal(s.repo, 'fahmiauliya/Trove');
  stored = { token: STORED_TOKEN, branch: 'bookmark-test' };
  s = await getSettings({ fetch: fileFetch('', 404) });
  assert.equal(s.token, STORED_TOKEN);
  assert.equal(s.branch, 'bookmark-test');
  assert.equal(s.source, 'options');
});

test('bad JSON counts as no file', async () => {
  stored = { token: STORED_TOKEN };
  for (const body of ['{ "token": ', 'null', '[]', '"github_pat_x"', '']) {
    const s = await getSettings({ fetch: fileFetch(body) });
    assert.equal(s.token, STORED_TOKEN, body);
    assert.equal(s.source, 'options');
  }
  assert.equal(await loadConfigFile({ fetch: fileFetch('{oops') }), null);
});

test('file values win over stored options; what the file leaves out comes from options', async () => {
  stored = { token: STORED_TOKEN, repo: 'someone/else', branch: 'stored-branch' };
  let s = await getSettings({ fetch: fileFetch(JSON.stringify({ token: FILE_TOKEN, branch: 'bookmark-test' })) });
  assert.equal(s.token, FILE_TOKEN);
  assert.equal(s.branch, 'bookmark-test');
  assert.equal(s.repo, 'someone/else');
  assert.equal(s.source, 'file');
  // Empty strings in the file don't count.
  s = await getSettings({ fetch: fileFetch(JSON.stringify({ token: '  ', branch: '' })) });
  assert.equal(s.token, STORED_TOKEN);
  assert.equal(s.branch, 'stored-branch');
});

test('parseConfig keeps only non-empty strings for the three keys', () => {
  assert.deepEqual(parseConfig('{"token":" t ","repo":5,"branch":"main","extra":"x"}'), { token: 't', branch: 'main' });
  assert.equal(parseConfig('not json'), null);
});
