import { defineConfig } from 'tinacms';

export default defineConfig({
  branch: 'main',
  clientId: process.env.TINA_CLIENT_ID!,
  token: process.env.TINA_TOKEN!,

  build: {
    outputFolder: 'admin',
    publicFolder: 'public',
  },

  media: {
    tina: {
      mediaRoot: 'uploads',
      publicFolder: 'public',
    },
  },

  schema: {
    collections: [
      {
        name: 'post',
        label: 'Posts & Newsletters',
        path: 'src/content/posts',
        format: 'md',
        ui: {
          defaultItem: () => ({
            title: 'New Parish Post',
            date: new Date().toISOString(),
            tags: [],
            draft: false,
          }),
        },
        fields: [
          {
            type: 'string',
            name: 'title',
            label: 'Title',
            isTitle: true,
            required: true,
          },
          {
            type: 'datetime',
            name: 'date',
            label: 'Date',
            required: true,
          },
          {
            type: 'string',
            name: 'tags',
            label: 'Tags',
            list: true,
            options: ['newsletter', 'news', 'events', 'announcements'],
          },
          {
            type: 'string',
            name: 'summary',
            label: 'Short summary (optional)',
            ui: { component: 'textarea' },
          },
          {
            type: 'image',
            name: 'pdfUrl',
            label: 'Newsletter PDF (optional)',
          },
          {
            type: 'boolean',
            name: 'draft',
            label: 'Draft (hide from site)',
          },
          {
            type: 'rich-text',
            name: 'body',
            label: 'Content',
            isBody: true,
          },
        ],
      },
    ],
  },
});
