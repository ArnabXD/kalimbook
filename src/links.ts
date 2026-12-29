export const SITE = "https://kalimbook.arnabxd.me";

const REPO =
  /^https?:\/\/(?:www\.)?(github\.com|tangled\.org)\/([^/?#]+\/[^/?#]+?)(?:\.git)?(?:\/blob\/([^?#]+)|\/)?(?:[?#].*)?$/i;

/** The raw file behind a GitHub or Tangled page. A repo means the songs.json on its main branch. */
export function fileUrl(address: string): string {
  const url = address.trim();
  const m = url.match(REPO);
  if (!m) return url;
  const [, host, repo, path = "main/songs.json"] = m;
  return host.toLowerCase() === "github.com"
    ? `https://raw.githubusercontent.com/${repo}/${path}`
    : `https://tangled.org/${repo}/raw/${path}`;
}

/** Opens the app with this library filled in, or a page on the site if the app is missing. */
export const shareLink = (url: string) => `${SITE}/add/?url=${encodeURIComponent(url)}`;

/**
 * A library's site, to show in place of its address. Code sites hold many people's files, so
 * theirs has the owner too. A backslash ends the host, as it does when the address is fetched.
 */
export function siteName(url: string): string {
  const m = url
    .trim()
    .match(/^https?:\/\/(?:[^/?#\\]*@)?(?:www\.)?(\[[^\]]*\]|[^/?#:\\]+)(?::\d*)?(?:[/\\]+([^/?#\\]+))?/i);
  if (!m) return url;
  const host = m[1].toLowerCase();
  const owner = m[2];
  if (!owner || !/^(github\.com|raw\.githubusercontent\.com|tangled\.org)$/.test(host)) return host;
  return `${host === "raw.githubusercontent.com" ? "github.com" : host}/${owner}`;
}
