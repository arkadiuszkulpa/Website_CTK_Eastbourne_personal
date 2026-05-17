/**
 * Build a single well-formed mailto URI for use in `<a href>`.
 * Strips duplicated `mailto:` prefixes (CMS / paste errors) without
 * rewriting valid `?subject=` / `&body=` query pairs on the remainder.
 */
export function normalizeMailtoHref(raw: string): string {
  let s = raw.trim();
  while (s.toLowerCase().startsWith('mailto:')) {
    s = s.slice(7).trimStart();
  }
  if (!s) return '';
  return `mailto:${s}`;
}
