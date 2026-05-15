/**
 * Cheap markdown → plaintext for listing cards and meta descriptions.
 * Not a full parser; tuned for parish-news style Markdown (headings, links, emphasis).
 */
export function markdownToPlainText(markdown: string, maxInputChars = 8000): string {
  let s = markdown.length > maxInputChars ? markdown.slice(0, maxInputChars) : markdown;
  s = s.replace(/\r\n/g, '\n');
  // Drop fenced code (and inline code ticks)
  s = s.replace(/```[\s\S]*?```/g, ' ');
  s = s.replace(/`[^`]*`/g, ' ');
  // Images ![alt](url) → alt text
  s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1 ');
  // Links [text](url) → text
  s = s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1 ');
  s = s.replace(/\[([^\]]+)\]\[[^\]]*]/g, '$1 ');
  // ATX headings
  s = s.replace(/^#{1,6}\s+(.+)$/gm, '$1 ');
  // Setext-style underline headings (rare)
  s = s.replace(/^\s*[-=]{2,}\s*$/gm, ' ');
  // Blockquotes, lists
  s = s.replace(/^>\s?/gm, '');
  s = s.replace(/^[\t ]*[-*+]\s+/gm, '');
  s = s.replace(/^\d+\.\s+/gm, '');
  // HR
  s = s.replace(/^[\t ]*[-*_]{3,}[\t ]*$/gm, ' ');
  // Bold / italic (nested patterns handled loosely)
  s = s.replace(/\*\*([^*]+)\*\*/g, '$1');
  s = s.replace(/\*([^*]+)\*/g, '$1');
  s = s.replace(/__([^_]+)__/g, '$1');
  s = s.replace(/_([^_]+)_/g, '$1');
  // Strip simple HTML / MDX-looking tags
  s = s.replace(/<[^>]+>/g, ' ');
  s = s.replace(/\n+/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

/**
 * Plaintext suitable for cards (word-boundary trim + ellipsis).
 */
export function plainTextExcerpt(markdown: string, maxChars = 220): string {
  const plain = markdownToPlainText(markdown);
  if (!plain) return '';
  if (plain.length <= maxChars) return plain;
  const slice = plain.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > maxChars * 0.55 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[.,;:!?…\s]+$/u, '').trim()}…`;
}

/**
 * Shorter blurb for `<meta name="description">` and Open Graph.
 */
export function metaDescriptionFromBody(markdown: string, maxChars = 155): string {
  return plainTextExcerpt(markdown, maxChars);
}
