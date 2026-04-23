# parish-email-to-post (Cloudflare Email Worker)

Inbound email → new Markdown post in `src/content/posts/` → Cloudflare Pages rebuild.

## Deploy

```bash
cd workers/email-to-post
npx wrangler deploy
npx wrangler secret put GITHUB_TOKEN
```

Set `ALLOWED_SENDERS` (comma-separated) either in `wrangler.toml` or via
`npx wrangler secret put ALLOWED_SENDERS` if you prefer it encrypted.

## Wire up Email Routing

In the Cloudflare dashboard: Domain → Email → Email Routing → Routing rules →
Create address `post` → Action: Send to a Worker → select
`parish-email-to-post`.

## Test

Send an email from an allowed address to `post@<parish-domain>`:

- Subject becomes the post title.
- Body becomes the post content.
- Include `[newsletter]` anywhere in the body to tag it as a newsletter.
