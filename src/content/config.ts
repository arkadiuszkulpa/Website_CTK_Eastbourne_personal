import { defineCollection, z } from 'astro:content';

const homepage = defineCollection({
  type: 'data',
  schema: z.object({
    heroImage: z.string().optional(),
  }),
});

const posts = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    summary: z.string().optional(),
    attachment: z.string().optional(),
    status: z.enum(['published', 'draft', 'archived']).default('published'),
  }),
});

export const collections = { posts, homepage };
