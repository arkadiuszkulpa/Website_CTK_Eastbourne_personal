/**
 * Single accessor for the `siteSettings` content entry.
 *
 * `getEntry('siteSettings', 'index')` yields `data` typed as `SiteSettings`
 * when the entry exists, but the content runtime does not always apply nested
 * Zod defaults the same way a plain `schema.parse()` does. We always run
 * `siteSettingsSchema.parse(entry?.data ?? {})` so `identity`, `contact`, and
 * `navigation` are fully populated (including when the file is missing).
 */
import { getEntry } from 'astro:content';
import { siteSettingsSchema, type SiteSettings } from '../content/schemas';

let cached: SiteSettings | null = null;

export async function loadSiteSettings(): Promise<SiteSettings> {
  if (cached) return cached;
  const entry = await getEntry('siteSettings', 'index');
  // Re-parse through the schema even when Astro has already validated: some
  // content-pipeline paths omit nested Zod defaults, leaving `identity` etc.
  // undefined at runtime (home hero, Base layout).
  cached = siteSettingsSchema.parse(entry?.data ?? {});
  return cached;
}
