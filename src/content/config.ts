import { defineCollection } from 'astro:content';
import { homepageSchema, postSchema } from './schemas';

const homepage = defineCollection({
  type: 'data',
  schema: homepageSchema,
});

const posts = defineCollection({
  type: 'content',
  schema: postSchema,
});

export const collections = { posts, homepage };
