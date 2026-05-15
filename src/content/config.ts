import { defineCollection } from 'astro:content';
import { homepageSchema, postSchema, siteSettingsSchema } from './schemas';

const homepage = defineCollection({
  type: 'data',
  schema: homepageSchema,
});

const posts = defineCollection({
  type: 'content',
  schema: postSchema,
});

const siteSettings = defineCollection({
  type: 'data',
  schema: siteSettingsSchema,
});

export const collections = { posts, homepage, siteSettings };
