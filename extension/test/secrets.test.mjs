// No GitHub token, and never extension/config.local.json, can be committed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findTokens, scan } from '../../scripts/check-secrets.mjs';

// Token-shaped strings are built at run time so this file never holds one.
const fakeFineGrained = ['github', 'pat', `${'A1'.repeat(11)}_${'z9'.repeat(29)}b`].join('_');
const fakeClassic = `gh${'p'}_${'Q7'.repeat(18)}`;
const fakeGhLogin = `gh${'o'}_${'R4'.repeat(18)}`; // shape of `gh auth token`

test('no tracked file in the repo holds a GitHub token or the local token file', () => {
  const root = new URL('../../', import.meta.url).pathname;
  const problems = scan({ cwd: root });
  assert.deepEqual(problems, [], problems.map((p) => `${p.file}:${p.line || ''} ${p.reason}`).join('\n'));
  // config.local.json is git-ignored.
  assert.ok(readFileSync(join(root, '.gitignore'), 'utf8').includes('extension/config.local.json'));
});

test('token shapes are found, placeholders are not', () => {
  assert.deepEqual(findTokens(`const t = "${fakeFineGrained}";`), [1]);
  assert.deepEqual(findTokens(`x\nAuthorization: token ${fakeClassic}`), [2]);
  assert.deepEqual(findTokens(`a\nb\n{"token": "${fakeGhLogin}"}`), [3]);
  assert.deepEqual(findTokens('"token": "github_pat_PASTE_YOUR_FINE_GRAINED_TOKEN_HERE"'), []);
  assert.deepEqual(findTokens("const TOKEN = 'github_pat_TESTONLY_not_a_real_token';"), []);
});

test('the pre-commit check refuses a staged token and a staged config.local.json', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trove-secrets-'));
  try {
    const git = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'pipe' });
    git('init', '-q');
    writeFileSync(join(dir, 'ok.js'), 'const fine = 1;\n');
    git('add', 'ok.js');
    assert.deepEqual(scan({ staged: true, cwd: dir }), []);
    writeFileSync(join(dir, 'leak.js'), `// oops\nconst t = '${fakeFineGrained}';\n`);
    execFileSync('mkdir', ['-p', join(dir, 'extension')]);
    writeFileSync(join(dir, 'extension/config.local.json'), '{"token":"github_pat_PLACEHOLDER"}');
    git('add', '-f', 'leak.js', 'extension/config.local.json');
    const problems = scan({ staged: true, cwd: dir }).map((p) => `${p.file}:${p.line || ''}`).sort();
    assert.deepEqual(problems, ['extension/config.local.json:', 'leak.js:2']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the pre-commit check refuses a staged gh login token (gho_)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'trove-secrets-'));
  try {
    const git = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'pipe' });
    git('init', '-q');
    writeFileSync(join(dir, 'notes.md'), `token:\n${fakeGhLogin}\n`);
    git('add', 'notes.md');
    const problems = scan({ staged: true, cwd: dir }).map((p) => `${p.file}:${p.line || ''}`);
    assert.deepEqual(problems, ['notes.md:2']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
