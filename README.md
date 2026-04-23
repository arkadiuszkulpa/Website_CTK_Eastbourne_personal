# website_CTK_Eastbourne

Parish website for Christ the King, Eastbourne.

**Stack:** Astro + TinaCMS + Cloudflare Pages + Cloudflare Email Worker.
Full architecture and handover notes live in
[`parish-site-setup-guide.md`](./parish-site-setup-guide.md).

## Repository layout

```
.
├── astro.config.mjs
├── package.json
├── tsconfig.json
├── src/
│   ├── content/
│   │   ├── config.ts             # Astro content collection schema (Zod)
│   │   └── posts/                # Markdown posts (source of truth)
│   ├── layouts/Base.astro        # Shared page chrome
│   ├── components/PostCard.astro # Post preview card
│   └── pages/
│       ├── index.astro           # Home
│       ├── news/index.astro      # All news
│       ├── news/[...slug].astro  # Individual post
│       └── newsletter/index.astro# Filtered: tag=newsletter
├── tina/config.ts                # TinaCMS editor schema
├── public/uploads/               # Media uploaded via TinaCMS
└── workers/email-to-post/        # Cloudflare Email Worker (email → post)
```

## Local development

```bash
npm install
cp .env.example .env.local   # fill in TINA_CLIENT_ID and TINA_TOKEN
npm run dev
```

- Site: <http://localhost:4321>
- TinaCMS editor: <http://localhost:4321/admin>

## Deploy

- Push to `main` → Cloudflare Pages rebuilds and deploys automatically.
- Email Worker deploy: see [`workers/email-to-post/README.md`](./workers/email-to-post/README.md).
