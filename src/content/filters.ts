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
//   - `published` non-newsletter: newest six appear on /latest/; older ones
//     (7th, 8th, … by date) appear on /latest/archive/ alongside posts
//     explicitly marked `archived`.
//   - `archived` posts appear on /latest/archive/ (and still get
//     /latest/<slug>/ if non-newsletter, or /newsletter/ for newsletters).
//   - Newsletter posts (tagged 'newsletter' AND with an attachment URL)
//     appear on /newsletter/ when published, with detail pages for
//     anything non-draft. Tagged-newsletter posts without an attachment
//     are deliberately excluded — they'd render a broken PDF link.
import type { CollectionEntry } from 'astro:content';
import type { Post } from './schemas';

type PostEntry = { data: Post };

/** How many published news posts are listed on /latest/; the rest are on /latest/archive/. */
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
  publishedForLatest: CollectionEntry<'posts'>[],
  archived: CollectionEntry<'posts'>[]
): CollectionEntry<'posts'>[] {
  const sorted = [...publishedForLatest].sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf()
  );
  const afterLatest = sorted.slice(LATEST_NEWS_MAX);
  return [...archived, ...afterLatest].sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf()
  );
}

/** Back link on a news article under /latest/ (archive vs main list; same cut-off as LATEST_NEWS_MAX). */
export function newsDetailBackLink(
  post: CollectionEntry<'posts'>,
  publishedForLatest: CollectionEntry<'posts'>[]
): { href: string; label: string } {
  if (post.data.status === 'archived') {
    return { href: '/latest/archive/', label: '← Back to archive' };
  }
  const sorted = [...publishedForLatest].sort(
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
