// Before each build: GitHub star counts for the Open Source repos, refreshed in
// public/github-stars.json ({ updated, stars: { "owner/repo": n } }), which is kept in
// git as the last known counts. The site shows
// them next to each repo's owner. Uses GITHUB_TOKEN when set (higher rate limit).
// It never fails the build: a repo it can't read is left out, and the card then
// shows the owner without stars.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const data = JSON.parse(readFileSync(new URL('../src/data/open-source.json', import.meta.url), 'utf8'));
const out = new URL('../public/github-stars.json', import.meta.url);
const repos = new Set();
for (const section of data) {
  for (const item of section.items || []) {
    const m = String(item.url).match(/^https?:\/\/(?:www\.)?github\.com\/([^/?#]+)\/([^/?#]+)/i);
    if (m) repos.add(`${m[1]}/${m[2].replace(/\.git$/, '')}`);
  }
}

const old = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')).stars || {} : {};
const stars = {};
let fresh = 0;
const headers = { 'User-Agent': 'trove-site', Accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

await Promise.all(
  [...repos].map(async (repo) => {
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}`, { headers, signal: AbortSignal.timeout(8000) });
      const json = await res.json();
      if (res.ok && Number.isFinite(json.stargazers_count)) {
        stars[repo] = json.stargazers_count;
        fresh += 1;
      }
      else if (old[repo] != null) stars[repo] = old[repo];
    } catch {
      if (old[repo] != null) stars[repo] = old[repo];
    }
  }),
);

// Rewritten only when a count changed, so a build without network leaves git clean.
if (JSON.stringify(stars) !== JSON.stringify(Object.fromEntries(Object.keys(stars).map((k) => [k, old[k]])))) {
  writeFileSync(out, `${JSON.stringify({ updated: new Date().toISOString(), stars }, null, 2)}\n`);
}
console.log(`github-stars: ${fresh} of ${repos.size} repos read from GitHub, ${Object.keys(stars).length} with a count`);
