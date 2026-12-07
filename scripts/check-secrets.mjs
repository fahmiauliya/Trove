// Refuses GitHub tokens in the repo.
//   node scripts/check-secrets.mjs            every tracked file (npm test runs this check too)
//   node scripts/check-secrets.mjs --staged   what is about to be committed (the pre-commit hook)
// It also refuses extension/config.local.json itself, which must stay local.
// Matches print the file and line, never the token.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Real token shapes: fine-grained github_pat_<22>_<59>, classic ghp_<36>, and the
// other ghX_ kinds (gho_ is the `gh auth token` login, then ghu_, ghs_, ghr_). Placeholders such as github_pat_PASTE_… don't match.
export const TOKEN_PATTERNS = [
  /github_pat_[A-Za-z0-9]{22}_[A-Za-z0-9]{59}/,
  /\bgh[pousr]_[A-Za-z0-9]{36}\b/,
  /github_pat_[A-Za-z0-9_]{60,}/,
];
export const LOCAL_CONFIG = 'extension/config.local.json';

const git = (args, opts = {}) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });

export function findTokens(text) {
  const hits = [];
  text.split('\n').forEach((line, i) => {
    if (TOKEN_PATTERNS.some((re) => re.test(line))) hits.push(i + 1);
  });
  return hits;
}

// [{ file, line? , reason }] for the tracked (or staged) files.
export function scan({ staged = false, cwd = process.cwd() } = {}) {
  const files = staged
    ? git(['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'], { cwd }).split('\0').filter(Boolean)
    : git(['ls-files', '-z'], { cwd }).split('\0').filter(Boolean);
  const problems = [];
  for (const file of files) {
    if (file === LOCAL_CONFIG) {
      problems.push({ file, reason: 'the local token file must never be committed' });
      continue;
    }
    let buf;
    try {
      buf = staged ? execFileSync('git', ['show', `:${file}`], { cwd, maxBuffer: 64 * 1024 * 1024 }) : readFileSync(join(cwd, file));
    } catch {
      continue; // deleted in the working tree
    }
    if (buf.includes(0)) continue; // binary
    for (const line of findTokens(buf.toString('utf8'))) problems.push({ file, line, reason: 'looks like a GitHub token' });
  }
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = scan({ staged: process.argv.includes('--staged') });
  if (problems.length) {
    console.error('Refusing: GitHub token or local token file found.');
    for (const p of problems) console.error(`  ${p.file}${p.line ? `:${p.line}` : ''}  ${p.reason}`);
    console.error('Remove it (keep tokens in extension/config.local.json, which is git-ignored).');
    process.exit(1);
  }
}
