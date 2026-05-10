// Named predicates for the content collection filters used across the
// /latest/* and /newsletter/* page routes.
//
// Why this lives here:
//   - DRY: each rule is defined once instead of duplicated as an inline
//     arrow at every call site.
//   - Testable: pure functions over Post data, no Astro runtime needed.
//   - Self-documenting: at the page, `getCollection('posts', forLatestDetail)`
//     reads better than the equivalent arrow.
//
// Visibility model encoded here:
//   - `draft` posts are never visible (no listing, no detail page).
//   - `published` and `archived` non-newsletter posts: appear on paginated /latest/ (5 per page).
//   - Newsletter posts (tagged 'newsletter' AND with an attachment URL)
//     appear on /newsletter/ when published, with detail pages for
//     anything non-draft. Tagged-newsletter posts without an attachment
//     are deliberately excluded — they'd render a broken PDF link.
import type { CollectionEntry } from 'astro:content';
import type { Post } from './schemas';

type PostEntry = { data: Post };

/** First-page size used by archive overflow helpers (see tests/page-filters.test.ts). */
const LATEST_FIRST_PAGE_SLOT_COUNT = 6;

const isNewsletter = ({ data }: PostEntry): boolean => data.tags.includes('newsletter');
const hasAttachment = ({ data }: PostEntry): boolean => Boolean(data.attachment);

/** Has a generated /latest/<slug>/ detail page. Includes archived posts. */
export function forLatestDetail(entry: PostEntry): boolean {
  return entry.data.status !== 'draft' && !isNewsletter(entry);
}

/** Listed on /newsletter/. Requires a downloadable attachment. */
export function forNewsletterListing(entry: PostEntry): boolean {
  return (
    entry.data.status === 'published' && isNewsletter(entry) && hasAttachment(entry)
  );
}

/** Has a generated /newsletter/<slug>/ detail page. Requires an attachment. */
export function forNewsletterDetail(entry: PostEntry): boolean {
  return entry.data.status !== 'draft' && isNewsletter(entry) && hasAttachment(entry);
}

/** Matches /latest/ paginated index: published, not newsletter. */
export function forLatestListing(entry: PostEntry): boolean {
  return entry.data.status === 'published' && !isNewsletter(entry);
}

/** Archive listing rows are archived-status items (any tag). */
export function forArchive(entry: PostEntry): boolean {
  return entry.data.status === 'archived';
}

/**
 * Combines archived entries with published news posts beyond the first “page”
 * slot count (pinned to 6 in unit tests). Intended for /latest/archive/.
 */
export function buildArchiveListing(
  publishedNews: CollectionEntry<'posts'>[],
  archivedEntries: CollectionEntry<'posts'>[],
): CollectionEntry<'posts'>[] {
  const sorted = [...publishedNews]
    .filter((e) => e.data.status === 'published' && !isNewsletter(e))
    .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
  const overflow = sorted.slice(LATEST_FIRST_PAGE_SLOT_COUNT);
  return [...archivedEntries, ...overflow];
}

export function newsDetailBackLink(
  entry: CollectionEntry<'posts'>,
  publishedNonNewsletter: CollectionEntry<'posts'>[],
): { href: string; label: string } {
  if (entry.data.status === 'archived') {
    return { href: '/latest/archive/', label: '← Back to archive' };
  }
  const sorted = [...publishedNonNewsletter].sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf(),
  );
  const idx = sorted.findIndex((e) => e.slug === entry.slug);
  if (idx === -1 || idx < LATEST_FIRST_PAGE_SLOT_COUNT) {
    return { href: '/latest/', label: '← Back to all news' };
  }
  return { href: '/latest/archive/', label: '← Back to archive' };
}
