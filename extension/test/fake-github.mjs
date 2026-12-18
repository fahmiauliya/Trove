// An in-memory fake of the GitHub endpoints the extension uses (Git Data API and
// contents). Used by the unit tests and the browser test.
import { readFileSync } from 'node:fs';
import { BOOKMARKS_PATH } from '../lib/core.js';

// The real bookmarks file, minus linear.app: the tests save linear.app, so it must not already
// be in the tree (a real test save put it there).
export const SAMPLE_URL = 'https://linear.app';
const realTree = JSON.parse(readFileSync(new URL('../../src/data/bookmarks.json', import.meta.url), 'utf8'));
const strip = (nodes) => nodes.filter((n) => n.url !== SAMPLE_URL).map((n) => (n.children ? { ...n, children: strip(n.children) } : n));
export const fileText = `${JSON.stringify(strip(realTree), null, 2)}\n`;
export const TOKEN = 'github_pat_TESTONLY_not_a_real_token';

// A tiny fake of the endpoints the client uses.
export function fakeGitHub({ branch = 'bookmark-test', status = {}, moveOnce = false, text = fileText, files = {} } = {}) {
  let n = 0;
  const sha = () => `sha${(n += 1)}`;
  const blobs = new Map();
  const trees = new Map();
  const commits = new Map();
  const refs = new Map();
  const calls = [];

  const put = (content, encoding) => {
    const s = sha();
    blobs.set(s, { content, encoding });
    return s;
  };
  const jsonSha = put(Buffer.from(text).toString('base64'), 'base64');
  const t0 = sha();
  const extra = Object.fromEntries(Object.entries(files).map(([path, b64]) => [path, put(b64, 'base64')]));
  trees.set(t0, { base: null, entries: { [BOOKMARKS_PATH]: jsonSha, ...extra } });
  const c0 = sha();
  commits.set(c0, { tree: t0, parents: [], message: 'init' });
  refs.set(branch, c0);

  const fileAt = (ref, path) => {
    const commitSha = refs.get(ref) || ref;
    let t = trees.get(commits.get(commitSha).tree);
    while (t) {
      // sha null: the file was deleted in that tree.
      if (path in t.entries) return t.entries[path];
      t = trees.get(t.base);
    }
    return null;
  };

  async function fetch(url, init = {}) {
    const method = init.method || 'GET';
    const u = new URL(url);
    const path = u.pathname.replace(/^\/repos\/fahmiauliya\/Trove/, '');
    calls.push({ method, path, headers: init.headers, body: init.body });
    const reply = (code, body) => ({
      ok: code >= 200 && code < 300,
      status: code,
      headers: new Map([['x-ratelimit-remaining', '4999']]),
      json: async () => body,
    });
    if (status.all) return reply(status.all, { message: 'nope' });
    if (init.headers?.Authorization !== `Bearer ${TOKEN}`) return reply(401, { message: 'Bad credentials' });
    const body = init.body ? JSON.parse(init.body) : null;

    if (method === 'GET' && path === '') return reply(200, { full_name: 'fahmiauliya/Trove', private: true, permissions: { push: true } });
    let m;
    // Like GitHub: GET works on /git/ref/heads/<name>, PATCH only on /git/refs/heads/<name>.
    if ((m = /^\/git\/(ref|refs)\/heads\/(.+)$/.exec(path))) {
      const name = decodeURIComponent(m[2]);
      if (!refs.has(name)) return reply(404, { message: 'Not Found' });
      if (method === 'GET') return reply(200, { object: { sha: refs.get(name) } });
      if (method !== 'PATCH' || m[1] !== 'refs') return reply(404, { message: 'Not Found' });
      if (moveOnce) {
        // Someone else commits first: the branch moves under us.
        moveOnce = false;
        const other = sha();
        commits.set(other, { tree: commits.get(refs.get(name)).tree, parents: [refs.get(name)], message: 'other' });
        refs.set(name, other);
      }
      const parent = commits.get(body.sha).parents[0];
      if (parent !== refs.get(name)) return reply(422, { message: 'Update is not a fast forward' });
      refs.set(name, body.sha);
      return reply(200, { object: { sha: body.sha } });
    }
    if ((m = /^\/git\/commits\/(\w+)$/.exec(path))) return reply(200, { sha: m[1], tree: { sha: commits.get(m[1]).tree } });
    if ((m = /^\/contents\/(.+)$/.exec(path))) {
      const s = fileAt(u.searchParams.get('ref'), m[1]);
      if (!s) return reply(404, { message: 'Not Found' });
      const b = blobs.get(s);
      const content = b.encoding === 'base64' ? b.content : Buffer.from(b.content).toString('base64');
      return reply(200, { sha: s, encoding: 'base64', content });
    }
    if (method === 'POST' && path === '/git/blobs') return reply(201, { sha: put(body.content, body.encoding) });
    if (method === 'POST' && path === '/git/trees') {
      const s = sha();
      trees.set(s, { base: body.base_tree, entries: Object.fromEntries(body.tree.map((e) => [e.path, e.sha])) });
      return reply(201, { sha: s });
    }
    if (method === 'POST' && path === '/git/commits') {
      const s = sha();
      commits.set(s, { tree: body.tree, parents: body.parents, message: body.message });
      return reply(201, { sha: s });
    }
    return reply(500, { message: `unhandled ${method} ${path}` });
  }

  return { fetch, calls, refs, commits, trees, blobs, fileAt, branch };
}

