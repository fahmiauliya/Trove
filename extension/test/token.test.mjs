// The options page accepts every kind of GitHub token, including the `gh auth token` login.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isGitHubToken, TOKEN_PREFIXES } from '../lib/token.js';
import { findTokens } from '../../scripts/check-secrets.mjs';

// Dummy tokens built at run time, so this file never holds a token-shaped string.
const dummy = (prefix) => `${prefix}${'T3'.repeat(18)}`;
const ghLogin = dummy(`gh${'o'}_`);

test('a gho_ token (gh auth token) passes the options check', () => {
  assert.equal(isGitHubToken(ghLogin), true);
  assert.equal(isGitHubToken(`  ${ghLogin}\n`), true); // pasted with whitespace
  // ...and the same shape is still blocked from commits.
  assert.deepEqual(findTokens(ghLogin), [1]);
});

test('every GitHub token kind passes', () => {
  assert.deepEqual(TOKEN_PREFIXES, ['github_pat_', 'ghp_', 'gho_', 'ghu_', 'ghs_', 'ghr_']);
  for (const p of TOKEN_PREFIXES) assert.equal(isGitHubToken(dummy(p)), true, p);
  assert.equal(isGitHubToken('github_pat_TESTONLY_not_a_real_token'), true);
});

test('things that are not GitHub tokens fail', () => {
  for (const v of ['', null, undefined, 'gho_', 'ghx_abc', 'gho_has space', 'gho_bad-dash', 'sk-abc123', 'Bearer gho_abc', 'GHO_ABC'])
    assert.equal(isGitHubToken(v), false, String(v));
});
