/**
 * Unit tests for the content collection Zod schemas.
 *
 * These schemas are the contract Astro applies to every Markdown post at
 * build time — a regression here means the site fails to build, or worse,
 * accepts malformed posts that crash a page render. Test the schema in
 * isolation (no Astro, no filesystem) so the failure modes are obvious.
 */
import { describe, expect, it } from 'vitest';
import { homepageSchema, postSchema } from '../src/content/schemas';

// Minimum required fields for a post; tests extend or omit from this base.
function basePostInput(): Record<string, unknown> {
  return {
    title: 'A new bulletin',
    date: '2026-04-30T00:00:00Z',
  };
}

describe('postSchema — required fields', () => {
  it('accepts a minimal valid post and applies defaults', () => {
    const result = postSchema.safeParse(basePostInput());
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.title).toBe('A new bulletin');
    expect(result.data.date).toBeInstanceOf(Date);
    expect(result.data.tags).toEqual([]);
    expect(result.data.status).toBe('published');
    expect(result.data.summary).toBeUndefined();
    expect(result.data.attachment).toBeUndefined();
  });

  it('rejects a post with no title', () => {
    const { title: _omit, ...input } = basePostInput();
    const result = postSchema.safeParse(input);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((i) => i.path.join('.') === 'title')).toBe(true);
  });

  it('rejects a post with no date', () => {
    const { date: _omit, ...input } = basePostInput();
    const result = postSchema.safeParse(input);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((i) => i.path.join('.') === 'date')).toBe(true);
  });

  it('rejects a post with a non-string title', () => {
    const result = postSchema.safeParse({ ...basePostInput(), title: 42 });
    expect(result.success).toBe(false);
  });
});

describe('postSchema — date coercion', () => {
  // z.coerce.date() defers to the Date constructor, which accepts a wide
  // variety of ISO 8601 strings. We pin down the formats editors actually
  // type so we get a loud failure if the schema's coercion behavior shifts
  // (e.g., switching to strict z.date()).
  const isoForms: Array<[string, string]> = [
    ['date-only', '2026-04-30'],
    ['ISO with Z (UTC)', '2026-04-30T12:34:56Z'],
    ['ISO with positive offset', '2026-04-30T12:34:56+02:00'],
    ['ISO with negative offset', '2026-04-30T12:34:56-05:00'],
    ['ISO with milliseconds', '2026-04-30T12:34:56.789Z'],
  ];

  it.each(isoForms)('parses %s ("%s") into a Date', (_label, input) => {
    const result = postSchema.safeParse({ ...basePostInput(), date: input });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.date).toBeInstanceOf(Date);
    expect(Number.isNaN(result.data.date.getTime())).toBe(false);
  });

  it('accepts a Date object directly', () => {
    const d = new Date('2026-04-30T00:00:00Z');
    const result = postSchema.safeParse({ ...basePostInput(), date: d });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.date.getTime()).toBe(d.getTime());
  });

  it('rejects a string that is not a parseable date', () => {
    const result = postSchema.safeParse({ ...basePostInput(), date: 'not a date' });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((i) => i.path.join('.') === 'date')).toBe(true);
  });
});

describe('postSchema — status enum', () => {
  it.each(['draft', 'published', 'archived'])(
    'accepts status="%s"',
    (status) => {
      const result = postSchema.safeParse({ ...basePostInput(), status });
      expect(result.success).toBe(true);
      if (!result.success) return;
      expect(result.data.status).toBe(status);
    },
  );

  it('rejects an unknown status value', () => {
    const result = postSchema.safeParse({ ...basePostInput(), status: 'pending' });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues.some((i) => i.path.join('.') === 'status')).toBe(true);
  });

  it('defaults status to "published" when omitted', () => {
    const result = postSchema.safeParse(basePostInput());
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.status).toBe('published');
  });
});

describe('postSchema — tags', () => {
  it('defaults tags to [] when omitted', () => {
    const result = postSchema.safeParse(basePostInput());
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.tags).toEqual([]);
  });

  it('preserves provided tags', () => {
    const result = postSchema.safeParse({
      ...basePostInput(),
      tags: ['news', 'newsletter'],
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.tags).toEqual(['news', 'newsletter']);
  });

  it('rejects non-array tags', () => {
    const result = postSchema.safeParse({ ...basePostInput(), tags: 'news' });
    expect(result.success).toBe(false);
  });

  it('rejects tags with non-string entries', () => {
    const result = postSchema.safeParse({ ...basePostInput(), tags: ['news', 42] });
    expect(result.success).toBe(false);
  });
});

describe('postSchema — optional fields', () => {
  it('accepts omitted summary and attachment', () => {
    const result = postSchema.safeParse(basePostInput());
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.summary).toBeUndefined();
    expect(result.data.attachment).toBeUndefined();
  });

  it('accepts a provided summary', () => {
    const result = postSchema.safeParse({ ...basePostInput(), summary: 'A short blurb.' });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.summary).toBe('A short blurb.');
  });

  it('accepts a provided attachment URL', () => {
    const result = postSchema.safeParse({
      ...basePostInput(),
      attachment: '/uploads/bulletin.pdf',
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.attachment).toBe('/uploads/bulletin.pdf');
  });
});

describe('postSchema — unknown fields', () => {
  // The schema uses default Zod behavior, which strips unknown keys silently
  // on parse. That's the right call for legacy frontmatter (e.g., a removed
  // `pdfUrl` field on old posts) — we don't want a redeploy to suddenly fail
  // on archived content.
  it('strips unknown fields without rejecting the post', () => {
    const result = postSchema.safeParse({
      ...basePostInput(),
      pdfUrl: '/uploads/legacy.pdf',
      author: 'Fr. Smith',
    });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).not.toHaveProperty('pdfUrl');
    expect(result.data).not.toHaveProperty('author');
    // Known fields still come through.
    expect(result.data.title).toBe('A new bulletin');
  });
});

describe('homepageSchema', () => {
  it('accepts an empty object (heroImage optional, groups default to empty)', () => {
    const result = homepageSchema.safeParse({});
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.heroImage).toBeUndefined();
    expect(result.data.groups).toEqual([]);
  });

  it('accepts a string heroImage', () => {
    const result = homepageSchema.safeParse({ heroImage: '/uploads/hero.jpg' });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.heroImage).toBe('/uploads/hero.jpg');
  });

  it('rejects a non-string heroImage', () => {
    const result = homepageSchema.safeParse({ heroImage: 42 });
    expect(result.success).toBe(false);
  });

  it('accepts a minimal group with icon only (no image)', () => {
    const result = homepageSchema.safeParse({
      groups: [
        {
          title: 'Test',
          description: 'Desc',
          icon: 'prayer',
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('rejects an unknown group icon', () => {
    const result = homepageSchema.safeParse({
      groups: [{ title: 'T', description: 'D', icon: 'invalid' }],
    });
    expect(result.success).toBe(false);
  });
});
