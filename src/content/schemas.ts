// Pure Zod schemas, separated from config.ts so they can be unit-tested
// without pulling in `astro:content` (a virtual module that only exists
// during Astro's build). config.ts wraps these with defineCollection.
import { z } from 'zod';

export const homepageSchema = z.object({
  heroImage: z.string().optional(),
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
export type SiteSettings = z.infer<typeof siteSettingsSchema>;
