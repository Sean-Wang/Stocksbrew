/**
 * The place a URL's hash names, decoded: "#filing-changes" is "filing-changes". A hash that is not valid encoding
 * ("#%E0%A4%A", a link cut short in an email) is taken as written, since decodeURIComponent throws on it.
 */
export function hashTarget(hash: string): string {
  const raw = hash.replace(/^#/, "");
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
