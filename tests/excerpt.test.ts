import { describe, expect, it } from 'vitest';
import {
  markdownToPlainText,
  metaDescriptionFromBody,
  plainTextExcerpt,
} from '../src/utils/excerpt';

describe('markdownToPlainText', () => {
  it('strips headings, links, emphasis', () => {
    const md = `## Hello **world**
Read [more](https://x.test) and *italic*.`;
    expect(markdownToPlainText(md)).toBe('Hello world Read more and italic.');
  });

  it('uses image alt text', () => {
    expect(markdownToPlainText('![ chapel ](/u.jpg)')).toBe('chapel');
  });

  it('removes fenced code', () => {
    const md = 'Intro\n\n```js\nconst x = 1\n```\nOutro';
    expect(markdownToPlainText(md)).toBe('Intro Outro');
  });

  it('collapses newlines to spaces', () => {
    expect(markdownToPlainText('A\n\nB')).toBe('A B');
  });
});

describe('plainTextExcerpt', () => {
  it('returns full string when short', () => {
    expect(plainTextExcerpt('Short line.', 80)).toBe('Short line.');
  });

  it('truncates at word boundary with ellipsis', () => {
    const long = 'one two three four five six seven eight nine ten eleven twelve';
    const out = plainTextExcerpt(long, 30);
    expect(out.endsWith('…')).toBe(true);
    expect(out.length).toBeLessThanOrEqual(33);
    expect(out).toMatch(/^one two three/);
  });

  it('returns empty for empty input', () => {
    expect(plainTextExcerpt('')).toBe('');
  });
});

describe('metaDescriptionFromBody', () => {
  it('uses a shorter default budget than card excerpts', () => {
    const md = '# Title\n\n' + 'word '.repeat(80);
    const meta = metaDescriptionFromBody(md);
    expect(meta.length).toBeLessThanOrEqual(158);
    expect(meta.endsWith('…')).toBe(true);
  });
});
