import { defineConfig } from 'tinacms';

export default defineConfig({
  branch: process.env.TINA_BRANCH ?? 'main',
  clientId: process.env.TINA_CLIENT_ID,
  token: process.env.TINA_TOKEN,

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
        label: 'Posts',
        path: 'src/content/posts',
        format: 'md',
        ui: {
          defaultItem: () => ({
            title: 'New Parish Post',
            date: new Date().toISOString(),
            tags: [],
            draft: false,
          }),
          filename: {
            slugify: (values: { tags?: string[]; title?: string }) => {
              const tag = values.tags?.[0] ?? 'post';
              const title = (values.title ?? 'new')
                .toLowerCase()
                .replace(/\s+/g, '-')
                .replace(/[^a-z0-9-]/g, '');
              return `${tag}-${title}`;
            },
          },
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
            options: ['news', 'events', 'announcements'],
          },
          {
            type: 'string',
            name: 'summary',
            label: 'Short summary (optional)',
            ui: { component: 'textarea' },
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
      {
        name: 'newsletter',
        label: 'Newsletters',
        path: 'src/content/newsletters',
        format: 'md',
        ui: {
          defaultItem: () => ({
            title: 'Parish Newsletter',
            date: new Date().toISOString(),
            draft: false,
          }),
          filename: {
            slugify: (values: { title?: string }) => {
              const title = (values.title ?? 'newsletter')
                .toLowerCase()
                .replace(/\s+/g, '-')
                .replace(/[^a-z0-9-]/g, '');
              return `newsletter-${title}`;
            },
          },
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
            type: 'image',
            name: 'pdfUrl',
            label: 'Newsletter PDF',
            ui: {
              validate: (value: string) => {
                if (!value) {
                  return 'A PDF file is required for newsletters.';
                }
              },
            },
          },
          {
            type: 'string',
            name: 'summary',
            label: 'Short summary (optional)',
            ui: { component: 'textarea' },
          },
          {
            type: 'boolean',
            name: 'draft',
            label: 'Draft (hide from site)',
          },
        ],
      },
    ],
  },
});
