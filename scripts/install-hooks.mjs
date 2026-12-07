// npm install runs this (the "prepare" script): point git at .githooks so the
// pre-commit token check runs. Outside a git checkout (e.g. a Vercel build) it does nothing.
import { execFileSync } from 'node:child_process';
try {
  execFileSync('git', ['rev-parse', '--is-inside-work-tree'], { stdio: 'ignore' });
  execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'ignore' });
} catch {
  // not a git checkout: nothing to do
}
