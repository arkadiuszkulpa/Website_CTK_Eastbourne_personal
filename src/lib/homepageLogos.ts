import { getEntry } from 'astro:content';
import { homepageSchema } from '../content/schemas';

const FALLBACK_LIGHT = '/uploads/branding/logo-light.png';
const FALLBACK_DARK = '/uploads/branding/logo-dark.png';

let cached: { logoLight: string; logoDark: string } | null = null;

/** Navbar brand images from `src/content/homepage/logo.json`. */
export async function loadHomepageLogos(): Promise<{ logoLight: string; logoDark: string }> {
  if (cached) return cached;
  const entry = await getEntry('homepage', 'logo');
  const data = homepageSchema.parse(entry?.data ?? {});
  cached = {
    logoLight: data.logoLight ?? FALLBACK_LIGHT,
    logoDark: data.logoDark ?? FALLBACK_DARK,
  };
  return cached;
}
