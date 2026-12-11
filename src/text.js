// Text from model cards, licence files, GGUF metadata and the Hub is untrusted. Before it is
// printed, control characters (including newlines and terminal escape sequences) and
// bidirectional overrides are replaced, so a model card cannot fake lines of the report.

const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u061C\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const MAX = 500;

/** One printable line: unsafe characters become spaces, and long text is shortened. */
export function cleanText(value, max = MAX) {
  const s = String(value ?? "").replace(UNSAFE, " ").replace(/ {2,}/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 3)}...` : s;
}

/** A link is shown only if it is a plain http(s) URL; anything else becomes null. */
export function cleanUrl(value) {
  const s = cleanText(value, 300);
  if (!s) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (u.username || u.password) return null;
    return u.href;
  } catch {
    return null;
  }
}
