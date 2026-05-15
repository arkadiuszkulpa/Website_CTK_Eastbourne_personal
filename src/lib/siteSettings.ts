/**
 * Single accessor for the `siteSettings` content entry.
 *
 * `getEntry('siteSettings', 'index')` returns `data` already parsed by the
 * Zod schema (defaults filled in for any omitted field) but typed as
 * `SiteSettings | undefined` because the entry could be missing on disk.
 * `loadSiteSettings` adds the missing-entry fallback by running the same
 * schema with an empty input — defaults make it a valid object — so every
 * caller can just destructure without ?-chaining the world.
 */
import { getEntry } from 'astro:content';
import { siteSettingsSchema, type SiteSettings } from '../content/schemas';

let cached: SiteSettings | null = null;

export async function loadSiteSettings(): Promise<SiteSettings> {
  if (cached) return cached;
  const entry = await getEntry('siteSettings', 'index');
  cached = entry?.data ?? siteSettingsSchema.parse({});
  return cached;
}
