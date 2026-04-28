# website_CTK_Eastbourne

Parish website for Christ the King, Eastbourne.

**Stack:** Astro + Sveltia CMS + Cloudflare Pages + Cloudflare Email Worker.
Full platform architecture and handover notes live in
[`MYAI4-WEB-PLATFORM.md`](./MYAI4-WEB-PLATFORM.md).

## Repository layout

```
.
├── astro.config.mjs
├── package.json
├── tsconfig.json
├── src/
│   ├── content/
│   │   ├── config.ts             # Astro content collection schema (Zod)
│   │   ├── homepage/             # Singleton: hero image
│   │   └── posts/                # Markdown posts (newsletters live here too, tagged)
│   ├── layouts/Base.astro        # Shared page chrome
│   ├── components/PostCard.astro # Post preview card
│   └── pages/
│       ├── index.astro           # Home
│       ├── news/index.astro      # All news (excludes newsletters)
│       ├── news/[...slug].astro  # Individual post
│       └── newsletter/index.astro# Posts tagged "newsletter"
├── public/
│   ├── admin/                    # Sveltia CMS UI (config.yml + index.html)
│   └── uploads/                  # Media files committed to repo
└── workers/email-to-post/        # Cloudflare Email Worker (email → post)
```

## Local development

```bash
npm install
npm run dev
```

- Site: <http://localhost:4321>
- Sveltia CMS editor: <http://localhost:4321/admin> (logs in via `auth.myai4.co.uk` — requires deployed auth worker)

For local content edits without the CMS, just edit Markdown files under `src/content/posts/` directly.

## Editing content (production)

1. Visit `/admin` on the live site.
2. Log in with the email and password provisioned by MyAI4.
3. Edit posts; click Save. Changes go live in ~60 seconds via Cloudflare Pages auto-deploy.

## Deploy

- Push to `main` → Cloudflare Pages rebuilds and deploys automatically (production).
- Push to `dev` → Cloudflare Pages preview deploy.
- Email Worker deploy: see [`workers/email-to-post/README.md`](./workers/email-to-post/README.md).
