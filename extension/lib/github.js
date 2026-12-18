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

// Every save is authored and committed as this identity, whatever account the token belongs to
// (without it GitHub uses the token owner's profile name and primary email).
export const COMMIT_IDENTITY = Object.freeze({ name: 'Fahmi Auliya', email: '219526211+fahmiauliya@users.noreply.github.com' });

export function createClient({ token, repo = 'fahmiauliya/Trove', branch = 'main', fetch: f = globalThis.fetch.bind(globalThis) }) {
  if (!token) throw new GitHubError('No GitHub token yet. Put it in extension/config.local.json, or open Options and paste it.', 0, 'token');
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

  // GitHub reads a branch at /git/ref/heads/<name> but updates it only at /git/refs/heads/<name>
  // (plural); a PATCH to the singular path is a 404.
  const branchPath = `heads/${branch.split('/').map(encodeURIComponent).join('/')}`;
  const refPath = `/git/ref/${branchPath}`;
  const updateRefPath = `/git/refs/${branchPath}`;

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
      if (info.permissions && info.permissions.push === false) {
        throw new GitHubError(`The token can read ${repo} but not write to it. Give it Contents: Read and write.`, 403, 'access');
      }
      const { commitSha } = await head();
      const tree = await readTree(commitSha);
      let bookmarks = 0;
      let folders = 0;
      const walk = (nodes) => {
        for (const n of nodes || []) {
          if (n.type === 'folder') {
            folders += 1;
            walk(n.children);
          } else if (n.type === 'bookmark') bookmarks += 1;
        }
      };
      walk(tree);
      return { fullName: info.full_name, private: info.private, commitSha, bookmarks, folders };
    },

    async load() {
      const h = await head();
      return { ...h, tree: await readTree(h.commitSha) };
    },

    // A file's bytes as base64 at a commit, or null when it isn't there (the saved
    // screenshot shown for a bookmark that is already in Trove).
    async readBase64(commitSha, path) {
      try {
        const file = await call('GET', `/contents/${path}?ref=${commitSha}`, null, path);
        if (file.content) return String(file.content).replace(/\s+/g, '');
        return (await call('GET', `/git/blobs/${file.sha}`, null, path)).content.replace(/\s+/g, '');
      } catch (err) {
        if (err.status === 404) return null;
        throw err;
      }
    },

    // A text file at a commit, or null when it isn't there.
    async readText(commitSha, path) {
      const b64 = await this.readBase64(commitSha, path);
      return b64 === null ? null : fromBase64(b64);
    },

    // Any set of file changes as ONE commit (Visuals pictures). prepare(head) reads what it
    // needs at head.commitSha and returns { files, message, ...anything }, where each file is
    // { path, text } or { path, base64 } or { path, remove: true }. If the branch moved in
    // between, it runs again on the new head. Returns prepare's result plus commitSha.
    async commitFiles(prepare) {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const current = await head();
        const p = await prepare(current);
        const tree = await Promise.all(
          p.files.map(async (f) => {
            if (f.remove) return { path: f.path, mode: '100644', type: 'blob', sha: null };
            const blob = await call('POST', '/git/blobs', f.text !== undefined ? { content: f.text, encoding: 'utf-8' } : { content: f.base64, encoding: 'base64' }, f.path);
            return { path: f.path, mode: '100644', type: 'blob', sha: blob.sha };
          }),
        );
        const made = await call('POST', '/git/trees', { base_tree: current.treeSha, tree }, 'the commit tree');
        const commit = await call(
          'POST',
          '/git/commits',
          { message: p.message, tree: made.sha, parents: [current.commitSha], author: { ...COMMIT_IDENTITY }, committer: { ...COMMIT_IDENTITY } },
          'the commit',
        );
        try {
          await call('PATCH', updateRefPath, { sha: commit.sha, force: false }, 'ref');
          return { ...p, commitSha: commit.sha };
        } catch (err) {
          if (err.kind !== 'conflict') throw err;
        }
      }
      throw new GitHubError('The branch kept moving while saving. Try again.', 409, 'conflict');
    },

    // plan(tree) returns { entry, folderPath, json, previewPath, tallPath? } (it throws on a duplicate).
    // webp is the preview's bytes, or null to keep the image as it is. `tall` (Bookmarks v2) is the
    // tall picture's bytes, written to plan's tallPath. One commit carries every file; if the
    // branch moved in between, everything is read again and planned once more.
    async save({ plan, webp, tall = null, message, base }) {
      const b64 = (x) => (!x ? null : typeof x === 'string' ? x : toBase64(x));
      const webpB64 = b64(webp);
      const tallB64 = b64(tall);
      let current = base || (await this.load());
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const p = plan(current.tree);
        const [jsonBlob, imgBlob, tallBlob] = await Promise.all([
          call('POST', '/git/blobs', { content: p.json, encoding: 'utf-8' }, BOOKMARKS_PATH),
          webpB64 ? call('POST', '/git/blobs', { content: webpB64, encoding: 'base64' }, 'the preview image') : null,
          p.tallPath && tallB64 ? call('POST', '/git/blobs', { content: tallB64, encoding: 'base64' }, 'the tall picture') : null,
        ]);
        const tree = await call(
          'POST',
          '/git/trees',
          {
            base_tree: current.treeSha,
            tree: [
              ...(imgBlob ? [{ path: p.previewPath, mode: '100644', type: 'blob', sha: imgBlob.sha }] : []),
              ...(tallBlob ? [{ path: p.tallPath, mode: '100644', type: 'blob', sha: tallBlob.sha }] : []),
              { path: BOOKMARKS_PATH, mode: '100644', type: 'blob', sha: jsonBlob.sha },
            ],
          },
          'the commit tree',
        );
        const commit = await call(
          'POST',
          '/git/commits',
          { message: message(p.entry), tree: tree.sha, parents: [current.commitSha], author: { ...COMMIT_IDENTITY }, committer: { ...COMMIT_IDENTITY } },
          'the commit',
        );
        try {
          await call('PATCH', updateRefPath, { sha: commit.sha, force: false }, 'ref');
          return { entry: p.entry, folderPath: p.folderPath, commitSha: commit.sha, previewPath: p.previewPath };
        } catch (err) {
          if (err.kind !== 'conflict') throw err;
          current = await this.load();
        }
      }
      throw new GitHubError('The branch kept moving while saving. Try again.', 409, 'conflict');
    },
  };
}
