// Pure Zod schemas, separated from config.ts so they can be unit-tested
// without pulling in `astro:content` (a virtual module that only exists
// during Astro's build). config.ts wraps these with defineCollection.
import { z } from 'zod';

/** One “Get Involved” card on the home page (`GroupCard`). */
export const homepageGroupSchema = z.object({
  title: z.string(),
  description: z.string(),
  icon: z.enum(['prayer', 'charity', 'ordinariate', 'youth']).optional(),
  /** Shown when `linkHref` is not set — mailto handled in `GroupCard`. */
  contact: z.string().optional(),
  contactLabel: z.string().optional(),
  linkHref: z.string().optional(),
  imageSrc: z.string().optional(),
  imageAlt: z.string().optional(),
});

export const homepageSchema = z.object({
  heroImage: z.string().optional(),
  groups: z.array(homepageGroupSchema).default([]),
});

/* ────────────────────────────────────────────────────────────────────────
 *  Site settings — single source of truth for the parish identity, the
 *  contact details, and the header/footer navigation. Everything here is
 *  read by `Base.astro` / `SiteHeader.astro` / `SiteFooter.astro` and the
 *  pages that render parish-specific strings (home hero, contact page,
 *  policy pages). Editing this collection — eventually via Sveltia CMS —
 *  is how a volunteer will rename the parish, swap the diocese, or add a
 *  new navbar entry, without touching a single `.astro` file.
 *
 *  Every nested object is `.default({})` so the data file only has to
 *  supply the keys it wants to override; defaults fill in the rest at
 *  parse time. That keeps schemas additive and JSON edits small.
 * ──────────────────────────────────────────────────────────────────── */

const navLinkSchema = z.object({
  label: z.string(),
  href: z.string(),
});

const churchSchema = z.object({
  name: z.string(),
  /** One physical-address line per array entry; rendered with <br /> between. */
  addressLines: z.array(z.string()).default([]),
  /** Free-form Google Maps query; the page wraps it in maps.google.com/?q=. */
  mapsQuery: z.string().optional(),
});

const siteIdentitySchema = z
  .object({
    /** Used in <title> as " — {siteTitle}" and in the document description fallback. */
    siteTitle: z.string().default('Christ the King Eastbourne'),
    /** Short brand label, e.g. "Christ the King" — used in alt text. */
    shortName: z.string().default('Christ the King'),
    /** Full legal-style name for the footer copyright line. */
    longName: z.string().default("Christ the King & St. Joachim's in Eastbourne"),
    /** Default <meta name="description"> when a page doesn't supply its own. */
    description: z
      .string()
      .default('Parish website for Christ the King, Eastbourne.'),
    /** Diocese display name (used in hero strapline and similar). */
    diocese: z.string().default('Diocese of Arundel & Brighton'),
    /** Town / city — appears under the hero title and elsewhere. */
    location: z.string().default('Eastbourne'),
    /** Home-page hero copy. */
    heroDiocese: z.string().default('Diocese of Arundel & Brighton'),
    heroTitle: z
      .string()
      .default("The parish of Christ the King\nwith St. Joachim's"),
    heroLocation: z.string().default('Eastbourne'),
  })
  .default({});

const siteContactSchema = z
  .object({
    /** Human-readable phone number, e.g. "01323 760048". */
    phoneDisplay: z.string().default('01323 760048'),
    /** Digits-only form used in `tel:` href. */
    phoneTel: z.string().default('01323760048'),
    email: z.string().default('priest.ctk@icloud.com'),
    facebookUrl: z
      .string()
      .default(
        'https://m.facebook.com/pages/category/Catholic-Church/Christ-the-King-with-St-Joachim-Eastbourne-318853938730184/'
      ),
    diocese: z
      .object({
        /** Display name on the diocese-logo link. */
        name: z.string().default('Diocese of Arundel and Brighton'),
        url: z.string().default('https://www.abdiocese.org.uk/'),
      })
      .default({}),
    /** One entry per parish church (CTK + St Joachim's today). Iterated on /contact/. */
    churches: z.array(churchSchema).default([]),
  })
  .default({});

const siteNavigationSchema = z
  .object({
    /**
     * Simple top-level links rendered after the (still-declarative) About Us
     * mega-menu in SiteHeader. Editing this array changes the navbar; the
     * About Us trigger is kept hand-rolled because it carries a mega panel
     * with five sub-items + icons — not worth shoe-horning into a JSON
     * blob until we genuinely need to edit it from the CMS.
     */
    primary: z.array(navLinkSchema).default([
      { label: 'Latest', href: '/latest/' },
      { label: 'Newsletter', href: '/newsletter/' },
      { label: 'Calendar', href: '/calendar/' },
      { label: 'Contact', href: '/contact/' },
    ]),
    /** Footer legal/info nav. Pure list, no icons, safe to fully data-drive. */
    footer: z.array(navLinkSchema).default([
      { label: 'Privacy', href: '/privacy/' },
      { label: 'Terms & Conditions', href: '/terms-conditions/' },
      { label: 'Child Protection', href: '/child-protection/' },
      { label: 'Safeguarding Policy', href: '/parish-safeguarding-policy/' },
      { label: 'Parish Hall Hire', href: '/parish-hall-bookings/' },
      { label: 'Can you help?', href: '/can-you-help/' },
    ]),
  })
  .default({});

export const siteSettingsSchema = z.object({
  /** Header logo for light theme. Optional — Base.astro falls back to a baked-in path. */
  logoLight: z.string().optional(),
  /** Header logo for dark theme. Optional — Base.astro falls back to a baked-in path. */
  logoDark: z.string().optional(),
  postsPerPage: z.number().int().min(1).max(20).default(5),
  /** Google Calendar ID (e.g. "abc123@group.calendar.google.com") embedded on /calendar/. */
  calendarId: z
    .string()
    .default(
      'bca411d32a18610a66b1c02d234e474da3442a4c010effca2d56f0e785c8b76c@group.calendar.google.com'
    ),
  identity: siteIdentitySchema,
  contact: siteContactSchema,
  navigation: siteNavigationSchema,
});

export const postSchema = z.object({
  title: z.string(),
  date: z.coerce.date(),
  tags: z.array(z.string()).default([]),
  image: z.string().optional(),
  attachment: z.string().optional(),
  status: z.enum(['published', 'draft', 'archived']).default('published'),
});

export type Post = z.infer<typeof postSchema>;
export type Homepage = z.infer<typeof homepageSchema>;
export type HomepageGroup = z.infer<typeof homepageGroupSchema>;
export type SiteSettings = z.infer<typeof siteSettingsSchema>;
export type NavLink = z.infer<typeof navLinkSchema>;
export type Church = z.infer<typeof churchSchema>;
