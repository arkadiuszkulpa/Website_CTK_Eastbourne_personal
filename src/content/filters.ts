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
//   - `published` non-newsletter posts appear on /latest/ AND have a
//     /latest/<slug>/ detail page.
//   - `archived` non-newsletter posts appear ONLY on /latest/archive/,
//     but they still have a /latest/<slug>/ detail page reachable via
//     direct link (matches the brief: "archived only on the archive
//     page" applies to listings, not URL availability).
//   - Newsletter posts (tagged 'newsletter' AND with an attachment URL)
//     appear on /newsletter/ when published, with detail pages for
//     anything non-draft. Tagged-newsletter posts without an attachment
//     are deliberately excluded — they'd render a broken PDF link.
import type { Post } from './schemas';

type PostEntry = { data: Post };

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

/** Listed on /latest/archive/. */
export function forArchive(entry: PostEntry): boolean {
  return entry.data.status === 'archived';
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
