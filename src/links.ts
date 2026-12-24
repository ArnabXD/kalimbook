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
