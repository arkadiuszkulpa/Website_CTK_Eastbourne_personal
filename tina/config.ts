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
            ui: {
              validate: (value: string, allValues: { tags?: string[] }) => {
                if (allValues.tags?.includes('newsletter') && !value) {
                  return 'A PDF is required when the Newsletter tag is selected.';
                }
              },
            },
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
