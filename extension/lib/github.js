// The GitHub side: read the bookmarks tree and save a bookmark as ONE commit through
// the Git Data API (blobs, tree, commit, update ref). `fetch` is passed in so the
// tests can run it against a mock. The token is only ever sent in the Authorization
// header; it is never logged or put into an error message.

import { BOOKMARKS_PATH } from './core.js';

const API = 'https://api.github.com';

export class GitHubError extends Error {
  constructor(message, status, kind) {
    super(message);
    this.name = 'GitHubError';
    this.status = status;
    this.kind = kind; // 'token' | 'access' | 'notfound' | 'branch' | 'conflict' | 'rate' | 'network' | 'other'
  }
}

// Clear words for each failure, with no token in them.
function errorFor(status, { repo, branch, what, rateLimited }) {
  if (status === 401) {
    return new GitHubError('GitHub rejected the token (wrong, expired or revoked). Paste a new one in Options.', 401, 'token');
  }
  if (status === 403 && rateLimited) {
    return new GitHubError('GitHub rate limit reached. Try again in a few minutes.', 403, 'rate');
  }
  if (status === 403) {
    return new GitHubError(`The token can't write to ${repo}. It needs Contents: Read and write on that repository.`, 403, 'access');
  }
  if (status === 404 && what === 'ref') {
    return new GitHubError(`Branch "${branch}" was not found in ${repo}. Create it on GitHub or pick another branch in Options.`, 404, 'branch');
  }
  if (status === 404) {
    return new GitHubError(`${repo} was not found with this token. Check the repository name in Options and that the token was given access to it.`, 404, 'notfound');
  }
  if ((status === 409 || status === 422) && what === 'ref') {
    return new GitHubError('The branch moved while saving.', status, 'conflict');
  }
  return new GitHubError(`GitHub answered ${status} while ${what === 'ref' ? 'reading the branch' : `working on ${what}`}.`, status, 'other');
}

// UTF-8 text or bytes to base64, in chunks so large screenshots don't overflow the stack.
export function toBase64(data) {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function fromBase64(b64) {
  const bin = atob(String(b64).replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function createClient({ token, repo = 'fahmiauliya/Trove', branch = 'main', fetch: f = globalThis.fetch.bind(globalThis) }) {
  if (!token) throw new GitHubError('No GitHub token yet. Open Options and paste your fine-grained token.', 0, 'token');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new GitHubError(`"${repo}" is not a repository name like owner/repo.`, 0, 'notfound');
  const ctx = { repo, branch };

  async function call(method, path, body, what) {
    let res;
    try {
      res = await f(`${API}/repos/${repo}${path}`, {
        method,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
      });
    } catch {
      throw new GitHubError('Could not reach GitHub. Check the connection and try again.', 0, 'network');
    }
    if (!res.ok) {
      const rateLimited = res.headers?.get?.('x-ratelimit-remaining') === '0';
      throw errorFor(res.status, { ...ctx, what, rateLimited });
    }
    return res.status === 204 ? null : res.json();
  }

  const refPath = `/git/ref/heads/${branch.split('/').map(encodeURIComponent).join('/')}`;

  // The branch head and the tree it points at.
  async function head() {
    const ref = await call('GET', refPath, null, 'ref');
    const commit = await call('GET', `/git/commits/${ref.object.sha}`, null, 'the latest commit');
    return { commitSha: ref.object.sha, treeSha: commit.tree.sha };
  }

  // The bookmarks tree as it is at that commit.
  async function readTree(commitSha) {
    const file = await call('GET', `/contents/${BOOKMARKS_PATH}?ref=${commitSha}`, null, BOOKMARKS_PATH);
    let text;
    if (file.content && file.encoding === 'base64') text = fromBase64(file.content);
    else {
      // Files over 1 MB come without content: read the blob instead.
      const blob = await call('GET', `/git/blobs/${file.sha}`, null, BOOKMARKS_PATH);
      text = fromBase64(blob.content);
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new GitHubError(`${BOOKMARKS_PATH} on "${branch}" is not valid JSON.`, 0, 'other');
    }
  }

  return {
    repo,
    branch,

    // Who the token can see: used by Options' "Check token".
    async check() {
      const info = await call('GET', '', null, repo);
      const { commitSha } = await head();
      await readTree(commitSha);
      if (info.permissions && info.permissions.push === false) {
        throw new GitHubError(`The token can read ${repo} but not write to it. Give it Contents: Read and write.`, 403, 'access');
      }
      return { fullName: info.full_name, private: info.private, commitSha };
    },

    async load() {
      const h = await head();
      return { ...h, tree: await readTree(h.commitSha) };
    },

    // plan(tree) returns { entry, json, previewPath } (it throws on a duplicate).
    // webp is the preview's bytes. One commit carries both files; if the branch
    // moved in between, everything is read again and planned once more.
    async save({ plan, webp, message, base }) {
      const webpB64 = toBase64(webp);
      let current = base || (await this.load());
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const p = plan(current.tree);
        const [imgBlob, jsonBlob] = await Promise.all([
          call('POST', '/git/blobs', { content: webpB64, encoding: 'base64' }, 'the preview image'),
          call('POST', '/git/blobs', { content: p.json, encoding: 'utf-8' }, BOOKMARKS_PATH),
        ]);
        const tree = await call(
          'POST',
          '/git/trees',
          {
            base_tree: current.treeSha,
            tree: [
              { path: p.previewPath, mode: '100644', type: 'blob', sha: imgBlob.sha },
              { path: BOOKMARKS_PATH, mode: '100644', type: 'blob', sha: jsonBlob.sha },
            ],
          },
          'the commit tree',
        );
        const commit = await call(
          'POST',
          '/git/commits',
          { message: message(p.entry), tree: tree.sha, parents: [current.commitSha] },
          'the commit',
        );
        try {
          await call('PATCH', refPath, { sha: commit.sha, force: false }, 'ref');
          return { entry: p.entry, commitSha: commit.sha, previewPath: p.previewPath };
        } catch (err) {
          if (err.kind !== 'conflict') throw err;
          current = await this.load();
        }
      }
      throw new GitHubError('The branch kept moving while saving. Try again.', 409, 'conflict');
    },
  };
}
