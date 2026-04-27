import { defineConfig } from 'tinacms';

export default defineConfig({
  branch:
    process.env.WORKERS_CI_BRANCH ??
    process.env.CF_PAGES_BRANCH ??
    process.env.TINA_BRANCH ??
    'main',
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
        name: 'homepage',
        label: 'Homepage Settings',
        path: 'src/content/homepage',
        format: 'json',
        ui: {
          allowedActions: { create: false, delete: false },
          global: true,
        },
        fields: [
          {
            type: 'image',
            name: 'heroImage',
            label: 'Hero Background Image',
          },
        ],
      },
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
            status: 'published',
          }),
          itemProps: (item: { title?: string; status?: string }) => ({
            label: item.status && item.status !== 'published' ? `${item.title} (${item.status.charAt(0).toUpperCase() + item.status.slice(1)})` : item.title,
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
            label: 'Tag (select one only)',
            list: true,
            options: ['news', 'event', 'announcement'],
            ui: {
              validate: (value: string[]) => {
                if (!value || value.length === 0) {
                  return 'Please select one tag.';
                }
                if (value.length > 1) {
                  return 'Please select only one tag — news, event, or announcement.';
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
            type: 'string',
            name: 'status',
            label: 'Status',
            options: [
              { value: 'published', label: 'Published' },
              { value: 'draft', label: 'Draft' },
              { value: 'archived', label: 'Archived' },
            ],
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
            slugify: (values: { date?: string }) => {
              const d = values.date ? new Date(values.date) : new Date();
              const dd = String(d.getDate()).padStart(2, '0');
              const mm = String(d.getMonth() + 1).padStart(2, '0');
              const yyyy = d.getFullYear();
              return `newsletter-${dd}.${mm}.${yyyy}`;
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
