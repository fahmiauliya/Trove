import { useEffect, useState } from 'react';

// Star counts for the Open Source repos. The build writes /github-stars.json
// (scripts/github-stars.mjs); a repo missing there (or in dev, where the file isn't
// built) is asked from GitHub's API in the browser once a day, kept in localStorage.
const KEY = 'trove:gh-stars';
const DAY = 24 * 60 * 60 * 1000;
let built = null;

function loadBuilt() {
  if (!built) {
    built = fetch('/github-stars.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => (j && j.stars) || {})
      .catch(() => ({}));
  }
  return built;
}

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

const asked = new Map();
function askGitHub(repo) {
  if (!asked.has(repo)) {
    asked.set(
      repo,
      fetch(`https://api.github.com/repos/${repo}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          const n = j && Number.isFinite(j.stargazers_count) ? j.stargazers_count : null;
          if (n != null) {
            const cache = readCache();
            cache[repo] = { n, at: Date.now() };
            try {
              localStorage.setItem(KEY, JSON.stringify(cache));
            } catch {
              /* storage full or blocked */
            }
          }
          return n;
        })
        .catch(() => null),
    );
  }
  return asked.get(repo);
}

// Returns { n, loading }: n is the count or null; loading is true until we know
// (the card shows a soft skeleton meanwhile, and nothing if no count comes).
export function useGithubStars(repo) {
  const [state, setState] = useState(() => {
    const c = repo && readCache()[repo];
    if (c && Date.now() - c.at < DAY) return { n: c.n, loading: false };
    return { n: null, loading: Boolean(repo) };
  });
  useEffect(() => {
    if (!repo) return undefined;
    let live = true;
    const done = (n) => live && setState({ n: n ?? null, loading: false });
    loadBuilt().then((stars) => {
      if (!live) return;
      if (stars[repo] != null) done(stars[repo]);
      else {
        const c = readCache()[repo];
        if (c && Date.now() - c.at < DAY) done(c.n);
        else askGitHub(repo).then(done);
      }
    });
    return () => {
      live = false;
    };
  }, [repo]);
  return state;
}

// 3300 → "3.3k", 74210 → "74.2k", 128000 → "128k", 950 → "950".
export function formatStars(n) {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return `${(k < 100 ? k.toFixed(1) : Math.round(k).toString()).replace(/\.0$/, '')}k`;
}
