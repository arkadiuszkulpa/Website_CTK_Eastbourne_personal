/**
 * Unit tests for the content collection filter predicates used across the
 * /latest/* and /newsletter/* page routes.
 *
 * Pages call e.g. `getCollection('posts', forLatestListing)` — these
 * predicates decide what shows up on each listing/detail route. A
 * regression here means drafts leak to production, archived posts vanish
 * from the archive, or newsletters with no PDF render a broken download
 * link. None of these would fail the build, so without these tests the
 * filter logic has no automated coverage.
 */
import { describe, expect, it } from 'vitest';
import type { CollectionEntry } from 'astro:content';
import {
  buildArchiveListing,
  forArchive,
  forLatestDetail,
  forLatestListing,
  newsDetailBackLink,
  forNewsletterDetail,
  forNewsletterListing,
} from '../src/content/filters';
import type { Post } from '../src/content/schemas';

function makePost(overrides: Partial<Post>): { data: Post } {
  return {
    data: {
      title: overrides.title ?? 'Some post',
      date: overrides.date ?? new Date('2026-04-30T00:00:00Z'),
      tags: overrides.tags ?? [],
      summary: overrides.summary,
      attachment: overrides.attachment,
      status: overrides.status ?? 'published',
    },
  };
}

// One fixture per (status × newsletter-tag × attachment) combination that
// a real post can land in. Each test asserts which of these the predicate
// keeps vs. drops, so a behavior change anywhere produces a clear matrix
// of pass/fail rows.
const fixtures = {
  publishedNews: makePost({ status: 'published', tags: ['news'] }),
  publishedNewsletterWithPdf: makePost({
    status: 'published',
    tags: ['newsletter'],
    attachment: '/uploads/bulletin.pdf',
  }),
  publishedNewsletterNoPdf: makePost({
    status: 'published',
    tags: ['newsletter'],
  }),
  draftNews: makePost({ status: 'draft', tags: ['news'] }),
  draftNewsletterWithPdf: makePost({
    status: 'draft',
    tags: ['newsletter'],
    attachment: '/uploads/draft.pdf',
  }),
  archivedNews: makePost({ status: 'archived', tags: ['news'] }),
  archivedNewsletterWithPdf: makePost({
    status: 'archived',
    tags: ['newsletter'],
    attachment: '/uploads/old.pdf',
  }),
};

describe('forLatestListing — what shows on /latest/', () => {
  it('includes published non-newsletter posts', () => {
    expect(forLatestListing(fixtures.publishedNews)).toBe(true);
  });

  it('excludes published newsletters (they have their own page)', () => {
    expect(forLatestListing(fixtures.publishedNewsletterWithPdf)).toBe(false);
    expect(forLatestListing(fixtures.publishedNewsletterNoPdf)).toBe(false);
  });

  it('excludes drafts', () => {
    expect(forLatestListing(fixtures.draftNews)).toBe(false);
    expect(forLatestListing(fixtures.draftNewsletterWithPdf)).toBe(false);
  });

  it('excludes archived posts (those live on the archive page)', () => {
    expect(forLatestListing(fixtures.archivedNews)).toBe(false);
    expect(forLatestListing(fixtures.archivedNewsletterWithPdf)).toBe(false);
  });
});

describe('forLatestDetail — what gets a /latest/<slug>/ detail page', () => {
  it('includes published non-newsletter posts', () => {
    expect(forLatestDetail(fixtures.publishedNews)).toBe(true);
  });

  it('includes archived non-newsletter posts (reachable by direct link)', () => {
    expect(forLatestDetail(fixtures.archivedNews)).toBe(true);
  });

  it('excludes drafts (no URL at all)', () => {
    expect(forLatestDetail(fixtures.draftNews)).toBe(false);
    expect(forLatestDetail(fixtures.draftNewsletterWithPdf)).toBe(false);
  });

  it('excludes newsletters (they have their own detail route)', () => {
    expect(forLatestDetail(fixtures.publishedNewsletterWithPdf)).toBe(false);
    expect(forLatestDetail(fixtures.archivedNewsletterWithPdf)).toBe(false);
  });
});

describe('forArchive — status flag (archived items are part of the archive list)', () => {
  it('includes archived posts regardless of newsletter tag', () => {
    expect(forArchive(fixtures.archivedNews)).toBe(true);
    expect(forArchive(fixtures.archivedNewsletterWithPdf)).toBe(true);
  });

  it('is false for published-only / draft (overflow published uses buildArchiveListing)', () => {
    expect(forArchive(fixtures.publishedNews)).toBe(false);
    expect(forArchive(fixtures.publishedNewsletterWithPdf)).toBe(false);
  });

  it('excludes drafts', () => {
    expect(forArchive(fixtures.draftNews)).toBe(false);
    expect(forArchive(fixtures.draftNewsletterWithPdf)).toBe(false);
  });
});

function mockPost(
  id: string,
  date: string,
  status: Post['status'] = 'published',
  tags: string[] = ['news'],
): CollectionEntry<'posts'> {
  return {
    id,
    slug: id,
    body: '',
    collection: 'posts',
    data: {
      title: id,
      date: new Date(date),
      tags,
      status,
    },
  } as CollectionEntry<'posts'>;
}

describe('buildArchiveListing — /latest/archive/ = archived + published beyond latest page', () => {
  it('includes 7th+ published news in date order, plus all archived', () => {
    const p: CollectionEntry<'posts'>[] = [];
    for (let i = 0; i < 7; i++) {
      p.push(mockPost(`p${i}`, `2026-05-0${i + 1}T12:00:00Z`));
    }
    const ar = [mockPost('old', '2020-01-01T00:00:00Z', 'archived')];
    const out = buildArchiveListing(p, ar);
    expect(out).toHaveLength(1 + 1);
    const titles = new Set(out.map((e) => e.data.title));
    expect(titles.has('old')).toBe(true);
    expect(titles.has('p0')).toBe(true);
  });
});

describe('newsDetailBackLink — article back button target', () => {
  it('archived post → archive', () => {
    const archived = mockPost('a', '2020-01-01T00:00:00Z', 'archived');
    expect(newsDetailBackLink(archived, [])).toEqual({
      href: '/latest/archive/',
      label: '← Back to archive',
    });
  });

  it('published in top 6 by date → latest index', () => {
    const pub = Array.from({ length: 6 }, (_, i) =>
      mockPost(`p${i}`, `2026-06-0${i + 1}T12:00:00Z`, 'published'),
    );
    expect(newsDetailBackLink(pub[0], pub).href).toBe('/latest/');
    expect(newsDetailBackLink(pub[0], pub).label).toBe('← Back to all news');
  });

  it('published 7th newest → archive', () => {
    const pub = Array.from({ length: 7 }, (_, i) =>
      mockPost(`p${i}`, `2026-06-0${i + 1}T12:00:00Z`, 'published'),
    );
    expect(newsDetailBackLink(pub[0], pub).href).toBe('/latest/archive/');
    expect(newsDetailBackLink(pub[0], pub).label).toBe('← Back to archive');
  });
});

describe('forNewsletterListing — what shows on /newsletter/', () => {
  it('includes published newsletters with an attachment', () => {
    expect(forNewsletterListing(fixtures.publishedNewsletterWithPdf)).toBe(true);
  });

  it('excludes newsletters with no attachment (would render a broken PDF link)', () => {
    expect(forNewsletterListing(fixtures.publishedNewsletterNoPdf)).toBe(false);
  });

  it('excludes non-newsletter posts', () => {
    expect(forNewsletterListing(fixtures.publishedNews)).toBe(false);
    expect(forNewsletterListing(fixtures.archivedNews)).toBe(false);
  });

  it('excludes drafts', () => {
    expect(forNewsletterListing(fixtures.draftNewsletterWithPdf)).toBe(false);
  });

  it('excludes archived newsletters (only published ones go on the listing)', () => {
    expect(forNewsletterListing(fixtures.archivedNewsletterWithPdf)).toBe(false);
  });
});

describe('forNewsletterDetail — what gets a /newsletter/<slug>/ detail page', () => {
  it('includes published newsletters with attachment', () => {
    expect(forNewsletterDetail(fixtures.publishedNewsletterWithPdf)).toBe(true);
  });

  it('includes archived newsletters with attachment (reachable by direct link)', () => {
    expect(forNewsletterDetail(fixtures.archivedNewsletterWithPdf)).toBe(true);
  });

  it('excludes drafts', () => {
    expect(forNewsletterDetail(fixtures.draftNewsletterWithPdf)).toBe(false);
  });

  it('excludes newsletters with no attachment', () => {
    expect(forNewsletterDetail(fixtures.publishedNewsletterNoPdf)).toBe(false);
  });

  it('excludes non-newsletter posts', () => {
    expect(forNewsletterDetail(fixtures.publishedNews)).toBe(false);
    expect(forNewsletterDetail(fixtures.archivedNews)).toBe(false);
  });
});

describe('coverage matrix — every fixture against every filter', () => {
  // Locks down the full rule table. If any cell flips, the test name
  // points straight at which (post-state, filter) pair changed behavior.
  // Maintained as a literal table so the intent is reviewable at a glance.
  type FilterName =
    | 'forLatestListing'
    | 'forLatestDetail'
    | 'forArchive'
    | 'forNewsletterListing'
    | 'forNewsletterDetail';
  const filters: Record<FilterName, (e: { data: Post }) => boolean> = {
    forLatestListing,
    forLatestDetail,
    forArchive,
    forNewsletterListing,
    forNewsletterDetail,
  };

  const expected: Record<keyof typeof fixtures, Record<FilterName, boolean>> = {
    publishedNews: {
      forLatestListing: true,
      forLatestDetail: true,
      forArchive: false,
      forNewsletterListing: false,
      forNewsletterDetail: false,
    },
    publishedNewsletterWithPdf: {
      forLatestListing: false,
      forLatestDetail: false,
      forArchive: false,
      forNewsletterListing: true,
      forNewsletterDetail: true,
    },
    publishedNewsletterNoPdf: {
      forLatestListing: false,
      forLatestDetail: false,
      forArchive: false,
      forNewsletterListing: false,
      forNewsletterDetail: false,
    },
    draftNews: {
      forLatestListing: false,
      forLatestDetail: false,
      forArchive: false,
      forNewsletterListing: false,
      forNewsletterDetail: false,
    },
    draftNewsletterWithPdf: {
      forLatestListing: false,
      forLatestDetail: false,
      forArchive: false,
      forNewsletterListing: false,
      forNewsletterDetail: false,
    },
    archivedNews: {
      forLatestListing: false,
      forLatestDetail: true,
      forArchive: true,
      forNewsletterListing: false,
      forNewsletterDetail: false,
    },
    archivedNewsletterWithPdf: {
      forLatestListing: false,
      forLatestDetail: false,
      forArchive: true,
      forNewsletterListing: false,
      forNewsletterDetail: true,
    },
  };

  for (const [fixtureName, fixture] of Object.entries(fixtures)) {
    for (const [filterName, filter] of Object.entries(filters) as Array<
      [FilterName, (e: { data: Post }) => boolean]
    >) {
      const want = expected[fixtureName as keyof typeof fixtures][filterName];
      it(`${filterName}(${fixtureName}) === ${want}`, () => {
        expect(filter(fixture)).toBe(want);
      });
    }
  }
});
