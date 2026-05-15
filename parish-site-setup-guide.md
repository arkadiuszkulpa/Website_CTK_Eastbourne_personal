# Parish Website Setup Guide
## Stack: Astro + TinaCMS + Cloudflare Pages + Email Worker
### Domain at Hostinger → DNS at Cloudflare

---

## Architecture overview

```
Hostinger          Cloudflare                    GitHub
(domain only) ──► DNS + Email Worker ──────────► Repo (source of truth)
                   Pages (hosting)     ◄──────── Astro builds on push
                        │
                   TinaCMS editor ────────────► volunteer logs in
                   (visual CMS UI)              clicks to edit/post
                        │
                   Email Worker ──────────────► parses inbound email
                   (automation)                 commits .md to GitHub
                                                → auto-rebuild → live
```

**Monthly cost: £0** (Cloudflare free tier covers all of this for a parish site)
**Domain renewal: ~£3–5/year at Hostinger** (keep as-is)

---

## Prerequisites

Before starting, make sure you have:
- [ ] GitHub account (create one at github.com if needed)
- [ ] Cloudflare account (cloudflare.com — free)
- [ ] TinaCMS Cloud account (tina.io — free, 2 users)
- [ ] Node.js 18+ installed locally (`node --version`)
- [ ] VS Code installed
- [ ] Git installed (`git --version`)

---

## Phase 1: GitHub repository

### 1.1 Create the repo

```bash
# In VS Code terminal or your shell:
npm create astro@latest parish-website -- --template minimal --typescript strict
cd parish-website
git init
git add .
git commit -m "initial astro setup"
```

Create a new repo on GitHub (github.com → New repository → name: `parish-website`, private or public, no README). Then push:

```bash
git remote add origin https://github.com/YOUR_USERNAME/parish-website.git
git branch -M main
git push -u origin main
```

### 1.2 Install dependencies

```bash
npm install tinacms @tinacms/cli
npm install @astrojs/mdx
```

---

## Phase 2: Project structure

Set up the folder structure. Claude Code can scaffold all of this — paste the prompt at the end of this guide.

```
parish-website/
├── src/
│   ├── content/
│   │   ├── posts/          ← all posts live here as .md files
│   │   │   └── welcome.md  ← first post example
│   │   └── config.ts       ← Astro content collection schema
│   ├── pages/
│   │   ├── index.astro     ← homepage
│   │   ├── news/
│   │   │   └── index.astro ← all posts
│   │   ├── newsletter/
│   │   │   └── index.astro ← filtered: tag=newsletter only
│   │   └── [...slug].astro ← individual post page
│   ├── layouts/
│   │   └── Base.astro      ← shared header/footer/nav
│   └── components/
│       └── PostCard.astro  ← reusable post preview card
├── tina/
│   └── config.ts           ← TinaCMS schema (what editors can edit)
├── public/
│   └── uploads/            ← PDF attachments land here
├── astro.config.mjs
├── package.json
└── tsconfig.json
```

### 2.1 Astro content collection schema

Create `src/content/config.ts`:

```typescript
import { defineCollection, z } from 'astro:content';

const posts = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    pdfUrl: z.string().optional(),   // newsletter PDF link
    draft: z.boolean().default(false),
  }),
});

export const collections = { posts };
```

### 2.2 TinaCMS config

Create `tina/config.ts`:

```typescript
import { defineConfig } from "tinacms";

export default defineConfig({
  branch: "main",
  clientId: process.env.TINA_CLIENT_ID!,
  token: process.env.TINA_TOKEN!,

  build: {
    outputFolder: "admin",
    publicFolder: "public",
  },

  media: {
    tina: {
      mediaRoot: "uploads",
      publicFolder: "public",
    },
  },

  schema: {
    collections: [
      {
        name: "post",
        label: "Posts & Newsletters",
        path: "src/content/posts",
        format: "md",
        ui: {
          // What the volunteer sees first — the list of posts
          defaultItem: () => ({
            title: "New Parish Post",
            date: new Date().toISOString(),
            tags: [],
            draft: false,
          }),
        },
        fields: [
          {
            type: "string",
            name: "title",
            label: "Title",
            isTitle: true,
            required: true,
          },
          {
            type: "datetime",
            name: "date",
            label: "Date",
            required: true,
          },
          {
            type: "string",
            name: "tags",
            label: "Tags",
            list: true,
            // Volunteers pick from these — no freeform typing needed
            options: ["newsletter", "news", "events", "announcements"],
          },
          {
            type: "image",
            name: "pdfUrl",
            label: "Newsletter PDF (optional)",
          },
          {
            type: "rich-text",
            name: "body",
            label: "Content",
            isBody: true,
          },
        ],
      },
    ],
  },
});
```

### 2.3 Newsletter archive page

Create `src/pages/newsletter/index.astro`:

```astro
---
import { getCollection } from 'astro:content';
import Base from '../../layouts/Base.astro';

// Only posts tagged 'newsletter', newest first
const allPosts = await getCollection('posts', ({ data }) =>
  !data.draft && data.tags.includes('newsletter')
);
const newsletters = allPosts.sort((a, b) =>
  b.data.date.valueOf() - a.data.date.valueOf()
);
---

<Base title="Parish Newsletter">
  <h1>Parish Newsletter</h1>
  <p>Our weekly newsletter. Click any entry to read online, or download the PDF.</p>

  <ul class="newsletter-list">
    {newsletters.map(post => (
      <li>
        <a href={`/news/${post.slug}`}>
          {post.data.title} — {post.data.date.toLocaleDateString('en-GB')}
        </a>
        {post.data.pdfUrl && (
          <a href={post.data.pdfUrl} class="pdf-link">📄 Download PDF</a>
        )}
      </li>
    ))}
  </ul>
</Base>
```

---

## Phase 3: TinaCMS Cloud setup

### 3.1 Create TinaCMS project

1. Go to **tina.io** → Sign in with GitHub
2. Click **New Project** → select your `parish-website` repo
3. Copy your **Client ID** and **Token** — you'll need these

### 3.2 Add environment variables

Create `.env.local` in project root (this file is gitignored — never commit it):

```
TINA_CLIENT_ID=your_client_id_here
TINA_TOKEN=your_token_here
```

Add to `.gitignore`:
```
.env.local
.env
```

### 3.3 Update astro.config.mjs

```javascript
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

export default defineConfig({
  integrations: [mdx()],
  output: 'static',
});
```

### 3.4 Add TinaCMS build script to package.json

```json
{
  "scripts": {
    "dev": "tinacms dev -c \"astro dev\"",
    "build": "tinacms build && astro build",
    "preview": "astro preview"
  }
}
```

### 3.5 Test locally

```bash
npm run dev
```

Visit `http://localhost:4321` → site  
Visit `http://localhost:4321/admin` → TinaCMS editor

---

## Phase 4: Cloudflare Pages deployment

### 4.1 Add Cloudflare account and add your domain

1. Go to **cloudflare.com** → create free account
2. Click **Add a site** → enter your parish domain (e.g. `christthekingeastbourne.co.uk`)
3. Select **Free plan**
4. Cloudflare will scan your existing DNS records — review and confirm

### 4.2 Point Hostinger nameservers at Cloudflare

In your Hostinger account:
1. Go to **Domains** → click your parish domain → **DNS / Nameservers**
2. Select **Change nameservers** → Custom
3. Enter the two Cloudflare nameservers shown in your Cloudflare dashboard (e.g. `lara.ns.cloudflare.com`, `tim.ns.cloudflare.com`)
4. Save — propagation takes 15 minutes to 24 hours

> From this point Cloudflare controls all DNS. Hostinger just holds the domain registration.

### 4.3 Deploy to Cloudflare Pages

In Cloudflare dashboard:
1. Go to **Workers & Pages** → **Create application** → **Pages** → **Connect to Git**
2. Authorise GitHub → select `parish-website` repo
3. Build settings:
   - **Framework preset**: Astro
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. Add environment variables (from TinaCMS):
   - `TINA_CLIENT_ID` = your client ID
   - `TINA_TOKEN` = your token
   - `NODE_VERSION` = `18`
5. Click **Save and Deploy**

### 4.4 Connect custom domain

In Cloudflare Pages → your project → **Custom domains**:
1. Click **Set up a custom domain**
2. Enter `christthekingeastbourne.co.uk` (use actual parish domain)
3. Cloudflare adds the DNS record automatically (since you're already using Cloudflare DNS)
4. SSL is automatic — no configuration needed

### 4.5 Verify deployment

- Push any change to `main` branch → Cloudflare rebuilds automatically in ~1 minute
- Check **Deployments** tab in Pages for build logs

---

## Phase 5: Email Worker (email → auto-post)

This is the automation that lets volunteers email a post directly onto the website.

**How it works:**
```
Volunteer sends email to post@christthekingeastbourne.co.uk
         ↓
Cloudflare Email Worker intercepts it
         ↓
Worker parses subject (→ title) and body (→ content)
         ↓
Worker commits a new .md file to GitHub via API
         ↓
Cloudflare Pages detects the push → rebuilds → post appears live
```

### 5.1 Enable Email Routing in Cloudflare

1. In Cloudflare dashboard → select your domain → **Email** → **Email Routing**
2. Click **Get started** → follow the wizard (adds MX records automatically)
3. Enable Email Routing

### 5.2 Create a GitHub Personal Access Token

1. GitHub → **Settings** → **Developer settings** → **Personal access tokens** → **Tokens (classic)**
2. Click **Generate new token** → name it `parish-email-worker`
3. Select scope: `repo` (full repo access)
4. Copy the token — you only see it once

### 5.3 Create the Email Worker

In Cloudflare dashboard → **Workers & Pages** → **Create application** → **Worker** → name it `parish-email-to-post` → **Create Worker**.

Replace the default code with:

```javascript
export default {
  async email(message, env, ctx) {
    // Parse the email
    const from = message.from;
    const subject = message.headers.get("subject") || "Parish Update";
    
    // Only accept emails from allowed senders (security)
    const allowedSenders = env.ALLOWED_SENDERS.split(",").map(s => s.trim().toLowerCase());
    if (!allowedSenders.includes(from.toLowerCase())) {
      console.log(`Rejected email from ${from} — not in allowed list`);
      return;
    }
    
    // Read the email body (plain text)
    const rawBody = await new Response(message.raw).text();
    
    // Extract plain text body (simple extraction — works for most email clients)
    let body = rawBody;
    const textMatch = rawBody.match(/Content-Type: text\/plain[\s\S]*?\n\n([\s\S]*?)(?=--|\n\nContent-Type|$)/);
    if (textMatch) body = textMatch[1].trim();
    
    // Generate filename from date + slugified title
    const date = new Date();
    const dateStr = date.toISOString().split("T")[0]; // 2026-04-22
    const slug = subject
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .slice(0, 50);
    const filename = `${dateStr}-${slug}.md`;
    
    // Build the Markdown file with frontmatter
    const content = `---
title: "${subject.replace(/"/g, '\\"')}"
date: "${date.toISOString()}"
tags: ["news"]
draft: false
---

${body}
`;
    
    // Commit to GitHub via Contents API
    const githubPath = `src/content/posts/${filename}`;
    const encoded = btoa(unescape(encodeURIComponent(content)));
    
    const response = await fetch(
      `https://api.github.com/repos/${env.GITHUB_REPO}/contents/${githubPath}`,
      {
        method: "PUT",
        headers: {
          "Authorization": `token ${env.GITHUB_TOKEN}`,
          "Content-Type": "application/json",
          "User-Agent": "parish-email-worker",
        },
        body: JSON.stringify({
          message: `New post via email: ${subject}`,
          content: encoded,
          branch: "main",
        }),
      }
    );
    
    if (!response.ok) {
      const err = await response.text();
      console.error(`GitHub API error: ${err}`);
    } else {
      console.log(`Post created: ${filename}`);
    }
  },
};
```

### 5.4 Add Worker secrets

In the Worker → **Settings** → **Variables**:

| Variable | Value |
|---|---|
| `GITHUB_TOKEN` | Your GitHub PAT from 5.2 |
| `GITHUB_REPO` | `your-username/parish-website` |
| `ALLOWED_SENDERS` | `volunteer@gmail.com,priest@diocese.org` (comma-separated, all who can post by email) |

Mark `GITHUB_TOKEN` as **Secret** (encrypted).

### 5.5 Connect Email Routing to the Worker

1. Cloudflare → your domain → **Email** → **Email Routing** → **Routing rules**
2. Click **Create address**
3. Custom address: `post` (so the address is `post@yourdomain.co.uk`)
4. Action: **Send to a Worker** → select `parish-email-to-post`
5. Save

### 5.6 Test it

Send an email to `post@yourdomain.co.uk` from one of the allowed senders:
- Subject: `Welcome to our new website`
- Body: Some test content

Check:
- GitHub repo → `src/content/posts/` → new .md file should appear within 30 seconds
- Cloudflare Pages → Deployments → a new build should trigger
- Live site → `/news/` → post should appear after build completes (~1 minute)

---

## Phase 6: TinaCMS editor for volunteers

### 6.1 Invite volunteers to TinaCMS

1. Go to **tina.io** → your project → **Users**
2. Invite up to 2 users by email (free tier limit)
3. They receive an email → create a TinaCMS account

### 6.2 Editor access URL

Volunteers access the editor at:  
`https://yourdomain.co.uk/admin`

No GitHub account needed. They log in with their TinaCMS email/password.

### 6.3 What volunteers see

The TinaCMS editor shows:
- A list of all posts (newest first)
- A **New Post** button
- Clicking a post → side-by-side editor: form on left, live preview on right
- Fields: Title, Date, Tags (dropdown), Summary, PDF upload, Content body
- **Save** → commits to GitHub → triggers Cloudflare build → live in ~1 minute

### 6.4 Newsletter workflow options

**Option A — Email (easiest, no login):**
1. Volunteer writes subject + body
2. Sends to `post@yourdomain.co.uk`
3. Done — appears on site automatically

**Option B — TinaCMS editor:**
1. Volunteer visits `yourdomain.co.uk/admin`
2. Logs in
3. Clicks **New Post**
4. Fills in Title + body, selects tag **newsletter**, uploads PDF
5. Clicks **Save**
6. Live in ~60 seconds

For the newsletter specifically: the tag `newsletter` makes it appear on `/newsletter/` automatically. The archived list sorts newest first with PDF download link if one was uploaded.

---

## Phase 7: Handover to parish

### 7.1 Create a parish Google account

- Email: `website@christtheking-eastbourne.co.uk` (or a Gmail if no parish email)
- This becomes the owner of: GitHub repo, Cloudflare account, TinaCMS project

### 7.2 Transfer ownership

- **GitHub**: Settings → Manage access → Transfer repository ownership to parish Google account
- **Cloudflare**: Account → Members → add parish account as Super Administrator
- **TinaCMS**: Project → Users → transfer owner role

### 7.3 Billing

- Everything is free — no card required on any service
- Hostinger domain renewal: ~£3–5/year, auto-renew, already set up

### 7.4 Write the one-page volunteer guide

Print this and give to each volunteer:

---
**How to post parish news**

**Option 1 — Send an email (easiest):**
- Write your news in an email
- Subject line = post title
- Send to: `post@christthekingeastbourne.co.uk`
- It will appear on the website within 2 minutes

**For a newsletter:**  
- Attach the PDF to the email
- The attachment will be uploaded automatically
- Tag it as a newsletter by writing `[newsletter]` anywhere in the email body

**Option 2 — Use the editor:**
- Go to: `christthekingeastbourne.co.uk/admin`
- Login: your email address, your password
- Click **New Post** → fill in the form → click **Save**

**Need help?** Contact [your name/number]

---

## Phase 8: Developer workflow (for you)

### Making changes

```bash
# Clone the repo if working on a new machine
git clone https://github.com/your-username/parish-website.git
cd parish-website
npm install

# Start local dev
npm run dev

# Make changes in VS Code
# Astro pages: src/pages/
# Layout: src/layouts/Base.astro
# TinaCMS schema: tina/config.ts

# Push changes
git add .
git commit -m "describe what changed"
git push origin main
# Cloudflare Pages deploys automatically
```

### Using Claude Code for changes

Claude Code can work directly in the repo. Point it at the project and describe what you want:

> "Add a Mass Times page to the parish website that shows a weekly schedule table. Use the existing Base layout."

> "Update the newsletter archive page to show a short excerpt from the post body under each title."

> "Add a contact form to the homepage that emails the parish."

Because everything is standard TypeScript/Astro/Zod, Claude Code handles it without needing custom skill files. The TinaCMS schema (`tina/config.ts`) is also plain TypeScript — Claude can add new fields to it directly.

### Adding a new page type (e.g. Events)

1. Add a new collection to `tina/config.ts`
2. Add a new content directory `src/content/events/`
3. Update `src/content/config.ts` with the Zod schema
4. Create the Astro page at `src/pages/events/index.astro`
5. Push — done

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Email sent but no post appeared | Check Worker logs in Cloudflare dashboard → Workers → your worker → Logs |
| Build failed | Check Cloudflare Pages → Deployments → click the failed build → read logs |
| TinaCMS editor shows error | Check `TINA_CLIENT_ID` and `TINA_TOKEN` are set in Cloudflare Pages environment variables |
| Domain not resolving | Nameserver propagation can take up to 24h — check at dnschecker.org |
| PDF not showing in newsletter | Make sure it was uploaded via TinaCMS media uploader, not just linked externally |

---

## Mobile-first development

### Core principle

All CSS is written **mobile-first**: default styles target the smallest screens, then `min-width` media queries progressively enhance the layout for larger viewports. Never write desktop styles first and override with `max-width`.

```css
/* ✅ Correct — mobile-first */
.card { flex-direction: column; }
@media (min-width: 768px) { .card { flex-direction: row; } }

/* ❌ Wrong — desktop-first */
.card { flex-direction: row; }
@media (max-width: 767px) { .card { flex-direction: column; } }
```

### Standard breakpoints

See the **Breakpoints** table in the Design System section below. Always use these exact values — do not introduce new breakpoints without a clear reason.

| Max-width overrides | When to use |
|---|---|
| `max-width: 767px` | Mobile-only overrides (e.g. stacking buttons, single column) |
| `max-width: 900px` | Nav collapse only — do not use for layout changes |
| `max-width: 600px` | Cookie bar only |

### Full-width sections

To break a section out of the constrained `site-main` container and stretch it to full viewport width:

```css
.full-section {
  width: 100vw;
  margin-left: calc(50% - 50vw);
}
```

Used for: hero, calendar section, latest posts slider, any dark-background band.

### Fluid typography

Always use `clamp()` for headings and body text — never hardcode a single `px` size that only works at one viewport width:

```css
/* ✅ Correct */
font-size: clamp(22px, 5vw, 48px);

/* ❌ Wrong */
font-size: 32px;
```

### Touch targets

All interactive elements (buttons, links, nav items) must have a minimum tap target of **44 × 44px**. Buttons use `min-height: 44px` and `padding: 13px 28px` by default.

### No horizontal scroll

- Never use fixed widths wider than the smallest supported viewport (~320px)
- Always add `max-width: 100%` to images and buttons
- Use `overflow: hidden` on slider cards to prevent content escape
- Test at 320px and 375px in Chrome DevTools

### Content width

Page content lives inside `.site-main` which uses `max-width` + `margin: auto` + `padding`. On mobile, padding is `0 1.25rem` on both sides — this is the only horizontal constraint. Never add additional horizontal padding inside `.site-main` that would make content feel cramped on small phones.

### What "full width on mobile" means

Every page section and card should use the **full available width** on mobile — no unnecessary horizontal margins. On mobile, `.site-main` already has `1.25rem` padding each side, which is correct and intentional. Do not add extra margin inside cards or sections on mobile.

---

## Design system

### Colour palette

Colours are managed via CSS custom properties in `src/layouts/Base.astro`. Light mode values are defined in `:root`, dark mode overrides in `[data-theme="dark"]`. The site uses a `data-theme` attribute on `<html>`, persisted in `localStorage`, with an anti-flash inline script in `<head>`.

#### CSS variables reference (current implementation)

| Token name | Role / usage | Light mode | Dark mode |
|---|---|---|---|
| `--fg` | Primary text | `#3D2B1A` | `#C8D4C2` |
| `--muted` | Secondary / meta text | `#6B5744` | `#8FA88A` |
| `--accent` | Interactive accent | `#2C3B2A` | `#3D5040` |
| `--bg` | Page background | `#EDE3D4` | `#2A3A2A` |
| `--bg-surface` | Card / surface background | `#FAF6EF` | `#1F2A1F` |
| `--bg-section` | Tinted section background | `#E3D6BF` | `#324532` |
| `--bg-tag` | Header / footer / tag surfaces | `#DDD1BC` | `#1A241A` |
| `--border` | Default border | `#C9BBA2` | `#3D5040` |
| `--dark-bg` | Deep dark accent | `#2C3B2A` | `#222D22` |
| `--gold` | Gold accent / CTA hover | `#C8973A` | `#E8A84A` |
| `--gold-light` | Gold tint / highlight | `#F5E6C8` | `#3D3020` |
| `--brown` | Brown accent | `#8C6B3E` | `#A07848` |
| `--text-light` | Light text on dark surfaces | `#FAF6EF` | `#C8D4C2` |
| `--text-footer` | Footer body text | `#6B5744` | `#8FA88A` |
| `--text-footer-link` | Footer links | `#B8872A` | `#A07840` |
| `--text-copyright` | Fine print / copyright | `#8C6B3E` | `#A8BFA5` |
| `--divider-dark` | Divider line on dark bg | `#8C6B3E` | `#3D5040` |
| `--text-subtle` | Subtle / placeholder text | `#9B8B7A` | `#5C7A58` |
| `--overlay-accent-08` | Accent overlay 8% | `rgba(42,58,42,0.08)` | `rgba(255,255,255,0.07)` |
| `--overlay-accent-18` | Accent overlay 18% | `rgba(42,58,42,0.18)` | `rgba(255,255,255,0.12)` |
| `--overlay-white-07` | White overlay 7% | `rgba(255,255,255,0.07)` | same |
| `--overlay-white-08` | White overlay 8% | `rgba(255,255,255,0.08)` | same |
| `--overlay-white-12` | White overlay 12% | `rgba(255,255,255,0.12)` | same |
| `--news-card-body` | News card body text | `#3d3429` | `var(--fg)` |
| `--news-card-meta` | News card meta text | `#5a4838` | `rgba(245,240,232,0.78)` |
| `--diocese-logo-filter` | Diocese logo image filter | — | `brightness(0.68) contrast(1.12) saturate(0.82)` |
| `--type-h3-size` | h3 fluid font size | `clamp(1.375rem, 1.2rem + 0.55vw, 1.625rem)` | same |

#### Ready-to-use CSS

```css
:root {
  --fg: #3D2B1A;
  --muted: #6B5744;
  --accent: #2C3B2A;
  --bg: #EDE3D4;
  --bg-surface: #FAF6EF;
  --bg-section: #E3D6BF;
  --bg-tag: #DDD1BC;
  --border: #C9BBA2;
  --dark-bg: #2C3B2A;
  --gold: #C8973A;
  --gold-light: #F5E6C8;
  --brown: #8C6B3E;
  --text-light: #FAF6EF;
  --text-footer: #6B5744;
  --text-footer-link: #B8872A;
  --text-copyright: #8C6B3E;
  --divider-dark: #8C6B3E;
  --text-subtle: #9B8B7A;
  --overlay-accent-08: rgba(42,58,42,0.08);
  --overlay-accent-18: rgba(42,58,42,0.18);
  --overlay-white-07: rgba(255,255,255,0.07);
  --overlay-white-08: rgba(255,255,255,0.08);
  --overlay-white-12: rgba(255,255,255,0.12);
  --news-card-body: #3d3429;
  --news-card-meta: #5a4838;
  --type-h3-size: clamp(1.375rem, 1.2rem + 0.55vw, 1.625rem);
}

[data-theme="dark"] {
  --fg: #C8D4C2;
  --muted: #8FA88A;
  --accent: #3D5040;
  --bg: #2A3A2A;
  --bg-surface: #1F2A1F;
  --bg-section: #324532;
  --bg-tag: #1A241A;
  --border: #3D5040;
  --dark-bg: #222D22;
  --gold: #E8A84A;
  --gold-light: #3D3020;
  --brown: #A07848;
  --text-light: #C8D4C2;
  --text-footer: #8FA88A;
  --text-footer-link: #A07840;
  --text-copyright: #A8BFA5;
  --divider-dark: #3D5040;
  --text-subtle: #5C7A58;
  --overlay-accent-08: rgba(255,255,255,0.07);
  --overlay-accent-18: rgba(255,255,255,0.12);
  --overlay-white-07: rgba(255,255,255,0.07);
  --overlay-white-08: rgba(255,255,255,0.08);
  --overlay-white-12: rgba(255,255,255,0.12);
  --news-card-body: var(--fg);
  --news-card-meta: rgba(245,240,232,0.78);
  --diocese-logo-filter: brightness(0.68) contrast(1.12) saturate(0.82);
}
```

#### Specificity and cascade rules

- Do not use `!important` in page or component styles.
- Avoid global overrides like `[data-theme="dark"] p` or `[data-theme="dark"] ul *`.
- Prefer token-driven styling (`var(...)`) and targeted class selectors.
- Use `:global(...)` only when styling layout classes from inside a page is unavoidable.

**Brand colours (cross logo — not themed):**
- Cross body: gold `#C8973A`
- Cross does not change between light/dark mode

---

### Breakpoints

| Name | Value | Usage |
|---|---|---|
| Mobile | `< 768px` | Single column, stacked hero (image on top), 1 slider card, footer links single column |
| Tablet (md) | `768px – 1023px` | Stacked hero, 3 slider cards, footer links in pairs, `--max: 90ch` |
| Nav collapse | `≤ 900px` | Hamburger replaces desktop nav (computed: prevents logo/link overlap) |
| Desktop (lg) | `≥ 1024px` | Split hero (image right), 4 slider cards as grid, dots hidden, full nav |

**Fluid typography (hero section):**  
Font sizes use `clamp(min, fluid-vw, max)` — they scale continuously with viewport width, no hard jumps between breakpoints.

| Element | Mobile | Tablet | Desktop |
|---|---|---|---|
| Hero title | `clamp(22px, 7vw, 34px)` | `clamp(28px, 4.5vw, 42px)` | `clamp(38px, 3.5vw, 56px)` |
| Hero description | `clamp(13px, 3.5vw, 16px)` | `clamp(14px, 1.8vw, 17px)` | `clamp(15px, 1.2vw, 18px)` |
| Hero padding | `clamp(18–28px, 5vw)` | `clamp(24–40px, 3.5vw)` | `clamp(40–72px, 4.5vw)` |

**Rule:** when the hero image is on top (tablet + mobile), all hero text must always be centred (`text-align: center`, `align-items: center`, `justify-content: center`).

---

## Summary of accounts to create

| Service | URL | Purpose | Cost |
|---|---|---|---|
| GitHub | github.com | Code repo | Free |
| Cloudflare | cloudflare.com | DNS + Pages + Email Worker | Free |
| TinaCMS | tina.io | Editor UI for volunteers | Free (2 users) |
| Hostinger | (existing) | Domain registration only | ~£3–5/year |

Total ongoing cost: **~£3–5/year** (domain renewal only)
