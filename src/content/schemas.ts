// Pure Zod schemas, separated from config.ts so they can be unit-tested
// without pulling in `astro:content` (a virtual module that only exists
// during Astro's build). config.ts wraps these with defineCollection.
import { z } from 'zod';

/** One “Get Involved” card on the home page (`GroupCard`). */
export const homepageGroupSchema = z.object({
  title: z.string(),
  description: z.string(),
  icon: z.enum(['prayer', 'charity', 'ordinariate', 'youth']),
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

export const siteSettingsSchema = z.object({
  postsPerPage: z.number().int().min(1).max(20).default(5),
});

export const postSchema = z.object({
  title: z.string(),
  date: z.coerce.date(),
  tags: z.array(z.string()).default([]),
  summary: z.string().optional(),
  image: z.string().optional(),
  attachment: z.string().optional(),
  status: z.enum(['published', 'draft', 'archived']).default('published'),
});

export type Post = z.infer<typeof postSchema>;
export type Homepage = z.infer<typeof homepageSchema>;
export type HomepageGroup = z.infer<typeof homepageGroupSchema>;
export type SiteSettings = z.infer<typeof siteSettingsSchema>;
