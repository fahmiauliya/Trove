// Every kind of GitHub token: fine-grained (github_pat_), classic (ghp_), OAuth such as
// the `gh auth token` login (gho_), GitHub App user, server and refresh tokens (ghu_, ghs_, ghr_).
// All of them go in the same "Authorization: Bearer" header.
export const TOKEN_PREFIXES = ['github_pat_', 'ghp_', 'gho_', 'ghu_', 'ghs_', 'ghr_'];

export function isGitHubToken(value) {
  const v = String(value || '').trim();
  return TOKEN_PREFIXES.some((p) => v.startsWith(p) && /^[A-Za-z0-9_]+$/.test(v.slice(p.length)) && v.length > p.length);
}
