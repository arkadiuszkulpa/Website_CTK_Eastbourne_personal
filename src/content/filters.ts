// Named predicates for the content collection filters used across the
// /latest/* and /newsletter/* page routes.
//
// Why this lives here:
//   - DRY: each rule is defined once instead of duplicated as an inline
//     arrow at every call site.
//   - Testable: pure functions over Post data, no Astro runtime needed.
//   - Self-documenting: at the page, `getCollection('posts', forArchive)`
//     reads better than the equivalent arrow.
//
// Visibility model encoded here:
//   - `draft` posts are never visible (no listing, no detail page).
//   - `published` non-newsletter: appear on /latest/ (paginated index);
//     anything beyond `LATEST_NEWS_MAX` newest also appears on
//     /latest/archive/ alongside posts explicitly marked `archived`.
//   - `archived` posts appear on /latest/archive/ (and still get
//     /latest/<slug>/ if non-newsletter, or /newsletter/<slug>/ for
//     newsletters with an attachment).
//   - Newsletter posts (tagged 'newsletter' AND with an attachment URL)
//     appear on /newsletter/ when published, with detail pages for
//     anything non-draft. Tagged-newsletter posts without an attachment
//     are deliberately excluded — they'd render a broken PDF link.
import type { CollectionEntry } from 'astro:content';
import type { Post } from './schemas';

type PostEntry = { data: Post };

/** How many published news posts headline /latest/ before they roll into /latest/archive/. */
export const LATEST_NEWS_MAX = 6;

const isNewsletter = ({ data }: PostEntry): boolean => data.tags.includes('newsletter');
const hasAttachment = ({ data }: PostEntry): boolean => Boolean(data.attachment);

/** Listed on /latest/ (the news index). */
export function forLatestListing(entry: PostEntry): boolean {
  return entry.data.status === 'published' && !isNewsletter(entry);
}

/** Has a generated /latest/<slug>/ detail page. Includes archived posts. */
export function forLatestDetail(entry: PostEntry): boolean {
  return entry.data.status !== 'draft' && !isNewsletter(entry);
}

/**
 * Single-entry archive predicate (tests, CMS docs). The live /latest/archive/
 * list is built with `buildArchiveListing` (archived + published overflow).
 */
export function forArchive(entry: PostEntry): boolean {
  return entry.data.status === 'archived';
}

/**
 * /latest/archive/: all `archived` posts, plus `published` news that are not
 * among the `LATEST_NEWS_MAX` newest (same date order as /latest/).
 */
export function buildArchiveListing(
  publishedPosts: CollectionEntry<'posts'>[],
  archivedPosts: CollectionEntry<'posts'>[]
): CollectionEntry<'posts'>[] {
  const sorted = [...publishedPosts].sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf()
  );
  const afterLatest = sorted.slice(LATEST_NEWS_MAX);
  return [...archivedPosts, ...afterLatest].sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf()
  );
}

/** Back link on a news article under /latest/ (archive vs main list; same cut-off as LATEST_NEWS_MAX). */
export function newsDetailBackLink(
  post: CollectionEntry<'posts'>,
  publishedPosts: CollectionEntry<'posts'>[]
): { href: string; label: string } {
  if (post.data.status === 'archived') {
    return { href: '/latest/archive/', label: '← Back to archive' };
  }
  const sorted = [...publishedPosts].sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf()
  );
  const topIds = new Set(sorted.slice(0, LATEST_NEWS_MAX).map((p) => p.id));
  if (topIds.has(post.id)) {
    return { href: '/latest/', label: '← Back to all news' };
  }
  return { href: '/latest/archive/', label: '← Back to archive' };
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
