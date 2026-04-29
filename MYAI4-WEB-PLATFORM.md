# MyAI4 Web Platform
## Architecture, Business Model & Delivery Manifesto

> **Version:** 2.4  
> **Author:** MyAI4  
> **Repo:** `myai4/web-platform` — safe to commit  
> **Status:** Living document — update as the platform evolves

---

## 1. What this is

This document describes the MyAI4 web platform — a repeatable, AI-assisted approach to building and delivering managed websites and cloud-backed digital products for organisations of any size. It covers the full stack, the business model, the client relationship structure, the add-on module registry, and the exit pathways.

It is not a tutorial for a specific client site. It is the blueprint from which all client engagements are derived.

### 1.1 Who MyAI4 is

MyAI4 sits at the intersection of web delivery and AI/cloud engineering. Most web agencies can build a site. Very few can then extend that site with a production RAG pipeline over private documents, a Bedrock-backed AI assistant, a serverless data ingestion system, or a full AWS cloud architecture — all from the same team, the same codebase, the same conversation.

The web platform described here is the entry point. A static Astro site for a small charity costs them almost nothing and takes MyAI4 days to build. A multi-tenant SaaS product with AI-powered features for a financial services firm is the same team operating at the other end of the same capability spectrum.

The ceiling is full AI/cloud architecture. The floor is a parish newsletter site. The business model works at both ends because the marginal infrastructure cost is zero and Claude Code compresses the build time dramatically at every level of complexity.

### 1.2 Scope of this document

This document covers the web platform — the Astro + Cloudflare + Sveltia + MyAI4 Auth stack and its add-on modules. The MyAI4 Auth Worker is shared infrastructure serving all client sites. Its interface (the `gateway_url` each client points at) is described in section 5. Its internal implementation is documented separately in the private `myai4/auth-worker` repo and is never committed to client repositories.

---

## 2. Core philosophy

**The developer builds. The client edits. AI does most of the coding. Nobody maintains servers.**

**Content is sovereign.** All client content lives as Markdown files in a GitHub repository the client can own outright. No proprietary database, no vendor lock-in, no export process. If a client walks away they take their content intact.

**Infrastructure is commoditised.** Hosting, CDN, DNS, build pipelines, email routing — all of this runs on Cloudflare's free tier. The marginal cost of adding a new client site is zero. Value is in build quality and the support relationship, not infrastructure rent-seeking.

**The CMS layer is replaceable.** The editing UI sits on top of the content layer but has no special relationship with it. Swapping the CMS is a configuration change, not a migration. This protects clients from vendor decisions and protects MyAI4 from platform dependency.

**The platform is modular by design.** Every client starts on the same base layer. Dynamic features — AI chatbots, CRM, bookings, RAG pipelines, full AWS cloud stacks — are add-on modules connecting to the frontend via API endpoints. Whether those endpoints are Cloudflare Workers or AWS Lambda is invisible to the client and swappable without rebuilding the frontend.

---

## 3. Technology stack

### 3.1 The standard stack

```
Client domain registrar (any — Hostinger, Namecheap, client's existing)
        │ nameservers pointed at Cloudflare
        ▼
Cloudflare (free tier)
        ├── DNS management
        ├── Pages — static site hosting + global CDN
        ├── Email Routing + Email Worker — email-to-post automation
        └── Workers + D1 — MyAI4 Auth (see section 5)

GitHub (myai4 org or client-owned)
        ├── Astro source code (Claude Code authored, developer reviewed)
        ├── src/content/posts/*.md — all client content, fully portable
        ├── public/uploads/ — media files, version controlled
        ├── public/admin/ — Sveltia CMS, two static files, no build step
        └── Branch protection: main → live, dev → preview

Sveltia CMS (open source MIT, runs entirely in the browser)
        ├── Reads config.yml from public/admin/
        ├── Authenticates editors via MyAI4 Auth Worker
        └── Commits .md files to GitHub on editor save
```

### 3.2 Add-on module layer

The base stack is extended by optional modules. Each exposes an API endpoint the Astro frontend calls. The frontend is agnostic to whether the backend is Cloudflare or AWS.

```
Astro frontend (static, Cloudflare Pages)
        │
        ├── /api/chat      → [CF] Workers AI + Vectorize
        │                    [AWS] API Gateway → Lambda → Bedrock
        │
        ├── /api/enquiry   → [CF] Worker + D1
        │                    [AWS] API Gateway → Lambda → DynamoDB
        │
        ├── /api/book      → Cal.com embed (no backend needed)
        │                    [AWS] Lambda → RDS (complex scheduling)
        │
        └── /api/*         → any future module, same pattern
```

### 3.3 Why each component

| Component | Reason |
|---|---|
| **Astro** | TypeScript + Zod content collections, JSX-like syntax, excellent Claude Code compatibility, zero runtime server |
| **Cloudflare Pages** | Free tier, auto-deploy on Git push, global CDN, zero ops overhead |
| **Cloudflare Email Worker** | Email-to-post at zero cost — volunteer sends email, post appears on site |
| **Sveltia CMS** | Open source MIT, zero vendor dependency, config-as-code in repo, no seat limits, modern UI |
| **GitHub** | Source of truth for content and code, full version history, branch-based workflow |
| **MyAI4 Auth Worker** | Proxies GitHub commits on behalf of verified editors at `auth.myai4.co.uk` — hides all GitHub complexity from non-technical users |

### 3.4 What is deliberately excluded

- **No WordPress.** PHP hosting, plugin maintenance, security patching. Violates the no-servers principle.
- **No TinaCMS Cloud.** 2-seat limit on free tier, £25/month per site, uncertain long-term ownership after SSW acquisition.
- **No Netlify.** Git Gateway and Netlify Identity are deprecated. Pricing has moved toward enterprise.
- **No Vercel.** Soft free-tier limits create unpredictable billing at scale. Cloudflare is more consistent.
- **No proprietary content databases.** Content is always files. Files are portable without migration tooling.

---

## 4. How a client site is built

### 4.1 Developer workflow

```bash
npm create astro@latest client-name -- --template minimal --typescript strict
cd client-name
# Claude Code scaffolds full site from structured prompt (see section 8)
# Developer reviews, adjusts, commits
git push origin main
# Cloudflare Pages deploys automatically in ~60 seconds
```

Claude Code authors the Astro site. The developer is architect and reviewer. Iteration cycle: describe change → Claude Code implements → commit → live.

### 4.2 Content model

All client content uses Astro Content Collections with Zod schemas:

```typescript
// src/content/config.ts
import { defineCollection, z } from 'astro:content';

const posts = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    summary: z.string().optional(),
    attachment: z.string().optional(),
    status: z.enum(['draft', 'published', 'archived']).default('published'),
  }),
});

export const collections = { posts };
```

`status` is preferred over a `draft: boolean` because it gives editors an explicit publishing workflow: drafts are hidden from the live site, archived posts only surface on a dedicated archive page, published posts appear everywhere. Tags drive all filtered views. A newsletter archive page requires no additional module:

```typescript
const newsletters = await getCollection('posts', ({ data }) =>
  data.status === 'published' && data.tags.includes('newsletter')
);
```

One content type, tag filtering, done. No separate newsletter system.

### 4.3 Branch strategy

```
main      → Cloudflare builds → live client site
dev       → Cloudflare builds → preview (dev.client.pages.dev)
feature/* → no build (ignored in wrangler.toml)
```

GitHub branch protection: `main` and `dev` require PRs with one approval, no direct push, no force push.

### 4.4 Email-to-post automation

A Cloudflare Email Worker intercepts emails sent to `post@clientdomain.com`:

```
Volunteer writes email
Subject line → post title
Body → post content
PDF attachment → committed to /public/uploads/
        ↓
Email Worker parses message, builds Markdown with frontmatter
Commits .md file to GitHub via Contents API
        ↓
Cloudflare Pages detects commit → rebuilds → post live in ~60 seconds
```

This is the primary update mechanism for non-technical clients. No login, no interface, no training beyond "send an email to this address."

---

## 5. MyAI4 Auth — editor authentication

### 5.1 The problem it solves

Sveltia CMS's default mode requires editors to authenticate directly with GitHub. This is unsuitable for non-technical clients. The MyAI4 Auth Worker is a two-headed proxy: an OAuth-style login endpoint at `/auth` (editors enter email + password) and a GitHub Contents API proxy at `/git/` (every commit goes through the Worker, which holds the GitHub PAT and enforces branch policy). Editors never see repositories, tokens, or anything technical.

### 5.2 What client sites need to know

Each client site declares its identity, the auth worker endpoints, branch policy, and content vocabulary in `myai4-site.json` at the repo root:

```json
{
  "repo": "MyAI4WebDev/<client-repo>",
  "siteUrl": "https://<client-domain>",
  "auth": {
    "baseUrl": "https://<auth-worker-host>",
    "authEndpoint": "auth",
    "apiRoot": "https://<auth-worker-host>/git/"
  },
  "branchPolicy": {
    "main": "main"
  },
  "content": {
    "tagOptions": ["news", "event", "announcement"]
  }
}
```

`content.tagOptions` is the per-client tag vocabulary the editor sees in the CMS. Omit or leave empty for free-form text input. The platform schema is otherwise generic — `title`, `date`, `tags`, `summary`, optional `attachment` (any file type), `status` (draft/published/archived), `body`. Per-client UI behaviour (e.g., "posts tagged `newsletter` show on the Newsletter page") is implemented in the client's Astro pages, not in the CMS schema.

`scripts/build-admin-config.mjs` reads that file at build time and generates `public/admin/config.yml` with a standard `github` backend whose OAuth (`base_url` + `auth_endpoint`) and API (`api_root`) requests are routed at the worker. The generated file is gitignored — re-running `npm run build` (or `npm run dev`) regenerates it. This keeps the per-deploy CMS configuration deterministic and removes the temptation to hand-edit it on a feature branch.

The Worker handles everything else.

### 5.3 Branch resolution and policy

Two layers govern what branch the CMS reads/writes:

**Layer 1 — `myai4-site.json::branchPolicy` (per client)** maps build branches to CMS branches. With only `{ "main": "main" }`, every Cloudflare Pages preview build (dev, feature/*) generates an "inert" `config.yml` that points at `main`. The build branch tells the script *what kind of deploy this is*; the value tells the CMS *which branch to commit to*. Adding `"dev": "dev"` would let editors on the dev preview commit to `dev`.

**Layer 2 — Auth Worker policy table (shared platform infra)** is the enforcement layer. The Worker rejects any commit whose `Origin` header doesn't match the branch the request is targeting. Default policy: only the production origin is allowed to write to `main`; everything else is rejected. Per-client overrides expand this — e.g., adding `dev.<client>.pages.dev → dev` lets a dev-branch CMS work end-to-end.

A hand-edited `config.yml` cannot bypass Layer 2 — the Worker doesn't trust the CMS. See [`AUTH-WORKER-BRANCH-POLICY.md`](AUTH-WORKER-BRANCH-POLICY.md) for the full Worker spec.

For local development, `npm run dev` generates a config with `local_backend: true`. Sveltia routes commits through a local proxy (run `npx sveltia-cms-proxy-server` alongside `astro dev` to enable filesystem writes). If the proxy isn't running, Sveltia falls through to the remote backend, where the Worker rejects the localhost origin — so saves fail loudly rather than silently committing to production.

### 5.4 What the editor experiences

1. Visit `clientsite.co.uk/admin`
2. Enter email and password (provisioned by MyAI4 on onboarding)
3. See a clean list of posts — click to edit, or click New Post
4. Fill in the form, click Save
5. Content appears live within ~60 seconds

No GitHub account required. No Markdown knowledge required (Sveltia renders a rich text editor). No awareness of the build pipeline.

### 5.5 Auth Worker internals

The internal design — D1 schema, OAuth proxy logic, GitHub PAT management, user provisioning scripts — is documented in `myai4/auth-worker`. That repo is private and its contents are never committed to client repositories.

### 5.6 Exit pathway — removing the Auth Worker dependency

If a client exits the support package, drop the `auth` block from `myai4-site.json` and adjust the generator to emit a plain GitHub backend:

```yaml
backend:
  name: github
  repo: client/site
  branch: main
# no base_url / auth_endpoint / api_root — Sveltia talks to GitHub directly
```

Client creates a GitHub account, gets added as a repo collaborator, logs into Sveltia directly. No data migration. No content changes. The Auth Worker is simply no longer in the chain.

---

## 6. Business model

### 6.1 Service tiers

**Tier 0 — Build only (one-off fee)**
Complete site delivered, full ownership transferred. Client gets GitHub repo, Cloudflare account, domain stays at their registrar. Auth uses direct GitHub login — no MyAI4 Auth dependency. Ongoing cost to client: domain renewal only. MyAI4 involvement after handover: zero.

**Tier 1 — Hosted support (~£50/month)**
Repo in MyAI4 org. Editors use MyAI4 Auth (email/password, no GitHub exposure). MyAI4 handles user management, monitoring, minor fixes, dependency monitoring. Client can exit at any time.

**Tier 2 — Active support (~£100–150/month)**
Everything in Tier 1 plus an agreed monthly change allowance (e.g. 2 hours included). Design updates, new pages, content restructuring on request.

**Tier 3 — AWS/AI platform (day rate + pass-through)**
Full cloud architecture. API Gateway, Lambda, Bedrock, DynamoDB/RDS, Cognito, CloudWatch. AWS costs passed through at cost + 15–20% management margin. Support retainer negotiated separately per engagement.

### 6.2 Module registry

Add-on modules are independently deployable and priced on top of the base tier.

#### Cloudflare-native modules

Appropriate when: small data volume, no compliance requirements, budget under £1,000 for the module.

| Module | Stack | Build fee | Monthly |
|---|---|---|---|
| AI FAQ Chatbot | Workers AI + Vectorize | £500–800 | ~£20 |
| Simple CRM | Workers + D1 | £800–1,200 | ~£30 |
| Email capture / signups | Worker + D1 | £300 | ~£0 |
| Basic bookings | Cal.com embed + Worker | £200–400 | £0–15 |
| Contact forms + routing | Worker + Email | £300 | ~£0 |

#### AWS-native modules

Appropriate when: regulated sector, large data volume, multi-user systems, or building a product not a website.

| Module | Stack | Build fee | Monthly |
|---|---|---|---|
| RAG AI Assistant | Bedrock + Knowledge Base + OpenSearch | £2,500–4,000 | £100–300 |
| Full CRM | Lambda + DynamoDB + Cognito | £3,000–5,000 | £150–300 |
| Payments / Donations | Lambda + Stripe + DynamoDB | £1,500–2,500 | £50–100 + Stripe |
| Complex bookings | Lambda + RDS + Cognito | £2,000–3,500 | £100–200 |
| Data pipeline | S3 + Lambda + Glue + Athena | £3,000–6,000 | £100–400 |
| Full AWS cloud stack | Bespoke VPC + ECS/Lambda + RDS | Day rate | Pass-through + 20% |

#### Decision guide

```
Data volume > 500K records?                      → AWS
Client in regulated sector (FCA, ICO, NHS)?      → AWS
AI needs accurate citations over private docs?   → AWS (Bedrock)
Building a SaaS product rather than a website?  → AWS
Small charity / church / local business?         → Cloudflare
Module budget under £1,000?                      → Cloudflare
Uncertain → start Cloudflare, migrate if needed
```

### 6.3 Cost structure

| Item | Cost to MyAI4 |
|---|---|
| Cloudflare Pages (per site) | £0 |
| Cloudflare Email Worker (per site) | £0 |
| MyAI4 Auth Worker (shared, all clients) | £0 |
| Cloudflare D1 (shared) | £0 |
| GitHub repo | £0 |
| Domain | Client pays directly |
| AWS modules | Client pays AWS + 15–20% margin |
| **Total base infrastructure cost** | **£0/month** |

Margin is entirely on time and on AWS pass-through. Infrastructure is not a cost centre.

---

## 7. Client exit pathways

### 7.1 Tier 0 — build only

Client owns everything from day one. No exit process needed.

### 7.2 Tier 1/2 exit — full independence

```
1. Transfer GitHub repo to client's account
2. Transfer or recreate Cloudflare Pages project under client's account
3. Switch Sveltia config from MyAI4 Auth to direct GitHub (section 5.5)
4. Create GitHub account for client editor, add as repo collaborator
5. Remove client from MyAI4 Auth D1, revoke associated GitHub PAT
```

Handover time: 2–3 hours. Ongoing cost to client after exit: domain renewal only.

### 7.3 Exit fee

One month's retainer covers handover time. Include this in the initial engagement agreement.

---

## 8. AI-assisted development workflow

### 8.1 Claude Code as primary developer

```
1. Define site structure and content types       (30 min — human)
2. Generate Claude Code prompt from template     (15 min — human)
3. Claude Code scaffolds full Astro site         (automated)
4. Developer reviews, adjusts, commits           (1–2 hours — human)
5. Cloudflare deploys, client reviews            (async)
6. Iterate: describe change → Claude Code → commit → live
```

### 8.2 Why Astro works well with Claude Code

- `.astro` files = TypeScript frontmatter + JSX-like HTML — Claude's native idioms
- Content Collections use Zod — Claude writes Zod accurately and consistently
- Tag filtering is plain JavaScript — no DSL or template language to mislearn
- Vite error messages are readable — Claude can debug without many round trips
- No framework ambiguity unlike Next.js App Router vs Pages Router

### 8.3 New site prompt template

```
Build a complete Astro static site for [client name].

Content types:
- Posts (title, date, tags, summary, optional PDF URL, body)
- Tags: [comma-separated list relevant to client]

Pages:
- Home: [describe]
- News: all posts, newest first
- Newsletter: posts tagged 'newsletter', PDF download link shown
- [additional pages as needed]
- Contact: form that emails [address]

Design:
- Colours: [primary] [secondary] [accent]
- Font: system font stack (no external font services)
- Style: [minimal / traditional / modern / warm]
- Logo: [description or 'text only']

Technical:
- Astro with TypeScript strict mode
- Content Collections with Zod matching the types above
- Static output (no SSR)
- Sveltia CMS config at public/admin/config.yml
  gateway_url: https://auth.myai4.co.uk
- Base layout: src/layouts/Base.astro with nav and footer
- Mobile responsive, no external CSS framework
```

---

## 9. Repository structure

Every client site follows this structure:

```
client-name/
├── .github/
│   └── workflows/                     ← optional CI checks
├── docs/
│   └── HANDOVER.md                    ← client-specific handover notes
├── public/
│   ├── admin/
│   │   ├── index.html                 ← Sveltia CMS UI (CDN loaded, no build step)
│   │   └── config.yml                 ← GENERATED — gitignored
│   └── uploads/                       ← media files committed to repo
├── scripts/
│   └── build-admin-config.mjs         ← reads myai4-site.json, writes config.yml
├── src/
│   ├── content/
│   │   ├── config.ts                  ← Zod content collection schemas
│   │   └── posts/                     ← all .md content files
│   ├── layouts/
│   │   └── Base.astro
│   ├── components/
│   └── pages/
├── astro.config.mjs
├── myai4-site.json                    ← per-client repo, gateway URL, branchPolicy
├── package.json
├── tsconfig.json
└── wrangler.toml                      ← Cloudflare branch/build configuration
```

---

## 10. MyAI4 internal infrastructure

### 10.1 GitHub organisation

```
myai4 (GitHub org — dev@myai4.co.uk)
├── web-platform        ← this document
├── auth-worker         ← PRIVATE — auth implementation
├── module-templates    ← PRIVATE — reusable CF and Lambda starters
└── [client repos]      ← one per Tier 1/2 client
```

### 10.2 Cloudflare account

```
dev@myai4.co.uk Cloudflare account
├── Workers & Pages
│   ├── auth-worker          auth.myai4.co.uk — all clients
│   ├── [module workers]     one per active CF-native module
│   └── [client Pages sites] one per client
├── D1 Databases
│   └── myai4-cms-users      editor accounts, scoped by site_id
└── Email Routing
    └── configured per client domain
```

### 10.3 AWS account

```
dev@myai4.co.uk AWS (eu-west-2 primary region)
├── IAM: myai4-admin + client-scoped roles per engagement
├── Lambda: one stack per client AWS module
├── API Gateway: one per client with AWS modules
├── Bedrock: Claude Sonnet + Titan Embeddings enabled
├── S3: per-client data buckets, never shared between clients
├── DynamoDB / RDS: per engagement
└── CloudWatch: centralised logging, cost allocation tags per client
```

AWS costs tagged `client: name` and `module: name` for clean pass-through billing.

### 10.4 Account ownership

| Account | Owner email | Contains |
|---|---|---|
| Personal GitHub | personal | Personal projects only — never client work |
| GitHub myai4 org | `dev@myai4.co.uk` | All client repos, shared tooling |
| Cloudflare | `dev@myai4.co.uk` | All client sites, auth-worker, D1 |
| AWS | `dev@myai4.co.uk` | All AWS modules, Bedrock access |

---

## 11. Reference implementation: Christ the King Catholic Church, Eastbourne

The parish site is the first client and the reference build for this platform.

**Domain**: `christthekingeastbourne.org` (Hostinger registrar, Cloudflare DNS)  
**Repo**: `myai4/christtheking-website`  
**Tier**: Tier 1 during build, review at handover  
**Primary update workflow**: Email to `post@christthekingeastbourne.org` → auto-post  
**Secondary workflow**: Sveltia CMS at `/admin` via MyAI4 Auth  
**Content**: Parish news, Newsletter archive with PDF, Events, Mass times, Sacraments, Contact, Privacy

**Key decisions recorded:**
- Hostinger kept as registrar, DNS delegated to Cloudflare
- TinaCMS evaluated and rejected: seat limits, vendor dependency, cost/value mismatch at scale
- Sveltia CMS selected: open source, zero cost, config-as-code, no seat limits
- MyAI4 Auth chosen over direct GitHub: hides technical complexity from elderly volunteers
- Email Worker as primary update mechanism: zero training required
- Astro over Hugo: superior Claude Code compatibility, no Go template DSL

---

## 12. Changelog

| Version | Date | Notes |
|---|---|---|
| 1.0 | April 2026 | Initial architecture — parish site build |
| 1.1 | April 2026 | Module registry, AWS infrastructure, broader positioning |
| 2.0 | April 2026 | Split into platform doc (this) and auth-worker spec (private repo) |
| 2.1 | April 2026 | Replace `draft: boolean` with `status: enum(draft / published / archived)` in the standard posts schema |
| 2.2 | April 2026 | Build-time `config.yml` generation via `myai4-site.json` + `scripts/build-admin-config.mjs`; two-layer branch policy (per-client policy + shared Auth Worker enforcement) |
| 2.3 | April 2026 | Pin Auth Worker integration to actual deployment shape: `github` backend with `base_url` (OAuth at `/auth`) + `api_root` (Contents API proxy at `/git/`) |
| 2.4 | April 2026 | Generalise CMS schema: rename `pdfUrl` → `attachment` (any file type); move tag vocabulary into `myai4-site.json::content.tagOptions` so platform schema stays parish-agnostic |
