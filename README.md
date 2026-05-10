# website_CTK_Eastbourne

Parish website for Christ the King, Eastbourne.

**Stack:** Astro + Sveltia CMS + Cloudflare (Workers Static Assets + Email Worker).

## Repository layout

```
.
├── astro.config.mjs
├── package.json
├── tsconfig.json
├── myai4-site.json                 # per-site config: repo, domain, branch policy, tag vocabulary
├── src/
│   ├── content/
│   │   ├── config.ts               # Astro content collection schema (Zod)
│   │   ├── homepage/               # Singleton: hero image
│   │   └── posts/                  # Markdown posts (newsletters live here too, tagged)
│   ├── layouts/Base.astro
│   ├── components/PostCard.astro
│   └── pages/
│       ├── index.astro             # Home
│       ├── news/index.astro        # All news (excludes posts tagged 'newsletter')
│       ├── news/[...slug].astro    # Individual post page
│       └── newsletter/index.astro  # Posts tagged 'newsletter'
├── public/
│   ├── admin/
│   │   ├── index.html              # Sveltia CMS shell (CDN-loaded)
│   │   └── config.yml              # GENERATED at build time — gitignored
│   └── uploads/                    # media files committed to repo
├── scripts/
│   └── build-admin-config.mjs      # generates public/admin/config.yml from myai4-site.json
└── workers/email-to-post/          # Cloudflare Email Worker (email → post automation)
```

## Local development

Three modes, same code, different config — pick based on what you're testing.

### `npm run dev` — content + UI work, no live commits

```bash
npm install
npm run dev
```

- Site: <http://localhost:4321>
- CMS at `/admin` runs in **local backend mode**. To enable filesystem
  saves, run a Decap proxy alongside:
  ```bash
  npx sveltia-cms-proxy-server   # in a second terminal
  ```
  Without the proxy, save attempts fall through to the remote auth and are
  rejected — saves fail loudly rather than silently committing to production.
- For local-only test content edits, just edit Markdown files under
  `src/content/posts/` directly.

### `npm run dev:worker` — exercise the actual auth + commit flow locally

```bash
# In this repo:
npm run dev:worker

# In the auth worker repo (separate terminal, MyAI4 internal):
# `npx wrangler dev --remote`   ← runs the auth worker locally
```

- Site: <http://localhost:4321>
- CMS at `/admin` is configured with `base_url = http://127.0.0.1:8787`.
- Login uses real credentials from the platform; commits go to GitHub via
  the locally-running worker.

### Production / preview

- Push to `main` → Cloudflare builds and deploys to the live site
  (`christthekingeastbourne.org`).
- Push to `dev` → Cloudflare builds and deploys to the dev preview URL.
- Push to any other branch → no automatic build (intended for feature work).

## Editing content (production)

Content editors visit `/admin` on the live site:

1. Visit `https://christthekingeastbourne.org/admin/`
2. Sign in with the email and password provisioned by MyAI4 support.
3. Edit posts; click Save. Changes go live in ~60 seconds.

For account creation, password resets, or access issues, contact MyAI4 support.
Editors do not need (and should not have) GitHub accounts.

## Schema

Posts are validated by [src/content/config.ts](src/content/config.ts) with Zod:

| Field | Type | Notes |
|---|---|---|
| `title` | string | required |
| `date` | date (coerced) | required, ISO 8601 |
| `tags` | string[] | defaults to `[]`. Tag `newsletter` → newsletter page; others appear under news. |
| `image` | string? | optional hero image on the **post detail** page only (not on `/latest/` tiles) |
| `attachment` | string? | optional URL to a file (PDF, image, document) |
| `status` | enum: `draft` / `published` / `archived` | defaults to `published` |

Body is the Markdown content of the file. Listing cards and meta descriptions
derive a short plain-text excerpt from the body automatically (no separate
summary field). Tag vocabulary the editor sees in the CMS comes from
`myai4-site.json::content.tagOptions`.

## Deploying

- The Astro site auto-deploys on push to `main` or `dev`. No manual step.
- Email worker deploy: see [workers/email-to-post/README.md](workers/email-to-post/README.md).

## Tests

`tests/cms-crud.test.ts` exercises the **client → auth worker → GitHub** path
on every PR — login, read, create, update, delete, plus security-boundary
probes. Run locally with the env vars listed at the top of
[`.github/workflows/integration.yml`](.github/workflows/integration.yml):

```bash
WORKER_URL=... TEST_USER_EMAIL=... TEST_USER_PASSWORD=... \
TEST_PROJECT_ID=... TEST_REPO=... TEST_ORIGIN=... \
npm run test:integration
```

## Where things live

- **Content (posts, media):** in this repo, on `main`. Always portable Markdown.
- **CMS UI:** in this repo at `public/admin/index.html`, loads Sveltia from CDN.
- **CMS config:** generated at build time from `myai4-site.json` →
  `public/admin/config.yml` (gitignored).
- **Editor accounts and auth:** managed externally by MyAI4 support. The CMS
  is wired to authenticate via the URL set in `myai4-site.json::auth.baseUrl`.
- **Production hosting:** Cloudflare Workers Static Assets, deployed from this
  repo on push.

## For AI-assisted development

- Astro Content Collections + Zod is the source of truth for the schema. If
  you change `src/content/config.ts`, also update `myai4-site.json::content`
  if the editor-facing tag list needs to change.
- Don't hand-edit `public/admin/config.yml` — it's regenerated on every build.
- The auth backend URL in `myai4-site.json` is operational, not local. Don't
  swap it for `localhost:*` without using `npm run dev:worker` mode.
- New content fields require schema update + a regenerated `config.yml`
  (handled by `scripts/build-admin-config.mjs`).
