# Auth Worker — Branch Policy Specification

> **Audience:** developers of the `myai4/auth-worker` repo (private, shared across all client sites).
> **Purpose:** define how the Worker decides whether to accept or reject a commit request, based on the requesting site's origin and the target branch.
> **Status:** v1 — minimum viable policy. Iterate as the platform takes on more clients with non-trivial branch workflows.
>
> This file is hand-off material. Once implemented in `myai4/auth-worker`, it can be deleted from client repos.

---

## 1. Why this exists

Sveltia CMS uses the standard `github` backend, but with `base_url` and `api_root` overridden to point at the Worker:

- `POST /auth` — OAuth-style login. Editor submits email + password; Worker validates against its user store and issues a session token.
- `* /git/repos/...` — GitHub Contents API proxy. Sveltia sends what it thinks is a GitHub API call; the Worker authenticates the editor's session, applies branch policy, then forwards to GitHub using its own PAT.

The Worker holds the GitHub PAT(s) and is the only place credentials live — so it is also the only place that can be trusted to enforce branch policy.

Per-client `myai4-site.json` and the generated `config.yml` declare *intent* — they tell the CMS which branch to read from and write to. The Worker validates that intent against the platform's central policy. **A hand-edited or stolen `config.yml` cannot bypass the Worker.**

Current deployment: `https://myai4-auth-worker.crimson-resonance-b4f5.workers.dev`. A vanity domain (e.g. `auth.myai4.co.uk`) can be added later with no change to clients beyond bumping `myai4-site.json::auth.baseUrl` / `auth.apiRoot`.

---

## 2. Default policy (v1)

For every client, by default:

| Origin | Allowed write target |
|---|---|
| Production canonical origin (e.g. `https://christthekingeastbourne.org`) | `main` only |
| Anything else (preview deploys, localhost, unknown hosts) | nothing — reject all writes |

Read requests (`GET /repos/.../contents/...`) are unaffected by branch policy — anyone with a valid editor token can browse content from any allowed branch. Only writes are gated.

This default protects against:
- A developer running `npm run dev` and accidentally clicking Save on `localhost`.
- A preview deploy editor (e.g. on `dev.<client>.pages.dev`) editing what they think is a sandbox but is actually production.
- A copy-paste mistake where someone pastes a stale `config.yml` from another client.

---

## 3. Data model

The Worker maintains a per-client policy record in D1 (`myai4-cms-clients` table or equivalent):

```sql
CREATE TABLE client_branch_policy (
  client_id TEXT NOT NULL,           -- 'christ-the-king-eastbourne'
  origin TEXT NOT NULL,              -- 'https://christthekingeastbourne.org' (lowercased, no trailing slash)
  allowed_branch TEXT NOT NULL,      -- 'main'
  PRIMARY KEY (client_id, origin, allowed_branch)
);
```

One row = one (origin, branch) pair the client allows. Most clients on default policy will have exactly one row:

```sql
INSERT INTO client_branch_policy VALUES
  ('christ-the-king-eastbourne', 'https://christthekingeastbourne.org', 'main');
```

A client with a staging workflow opts in with a second row:

```sql
INSERT INTO client_branch_policy VALUES
  ('acme-corp', 'https://acme.com', 'main'),
  ('acme-corp', 'https://staging.acme.com', 'staging');
```

`client_id` joins to the existing user/credential table — the Worker already knows which client an authenticated request belongs to.

---

## 4. Request flow

All requests arrive at `/git/...` on the Worker. The path after `/git/` is the GitHub Contents API path Sveltia would have hit directly (e.g. `/git/repos/owner/name/contents/src/content/posts/foo.md?ref=main`).

For every write request (`PUT /git/repos/{owner}/{repo}/contents/{path}`, `DELETE /git/...`, `POST /git/repos/{owner}/{repo}/git/refs`, etc.):

1. **Authenticate** — verify the session token issued by `/auth`. Identifies `client_id` and `editor_id`.
2. **Extract intent** —
   - `origin` from the `Origin` header (fall back to `Referer` host if `Origin` is absent; reject if both missing).
   - `branch` from the request payload (`?ref=` query param on reads, `branch` JSON body field on writes, or branch suffix on `git/refs` operations).
3. **Lookup policy** —
   ```sql
   SELECT 1 FROM client_branch_policy
   WHERE client_id = ? AND origin = ? AND allowed_branch = ?;
   ```
4. **Decide** —
   - **Match found** → forward the request to GitHub with the Worker's PAT.
   - **No match** → reject with `403 Forbidden`, body:
     ```json
     {
       "error": "branch_policy_violation",
       "message": "Origin <origin> is not authorised to write to branch <branch>.",
       "client_id": "<client_id>"
     }
     ```
5. **Audit log** — every decision (accept and reject) writes a row to `audit_log` with `client_id`, `editor_id`, `origin`, `branch`, `path`, `decision`, `timestamp`. Rejects are also surfaced to a Cloudflare Workers analytics stream so platform owners notice unexpected rejections (e.g. a client's CMS hitting the wrong branch silently).

---

## 5. CMS-side error handling

When the Worker returns `403 branch_policy_violation`, Sveltia surfaces a generic "permission denied" toast. To improve UX without exposing platform internals, client sites can intercept the error in their `/admin/index.html`:

```html
<script>
  // Example: show a friendlier message when the Worker rejects a write.
  // (Pseudo-code — wire to Sveltia's actual error event when implementing.)
  window.addEventListener('sveltia:save-error', (e) => {
    if (e.detail?.code === 'branch_policy_violation') {
      alert('Saving is only available from the live site. Please use https://<production-domain>/admin');
    }
  });
</script>
```

This is optional. The Worker's job is to refuse — telling the editor *why* nicely is a client-side concern.

---

## 6. Edge cases

**Custom domains and `www.` prefixes.** Store the canonical origin only (e.g. `https://example.com`). Reject `https://www.example.com` unless explicitly added. Cloudflare Pages automatic preview URLs (`<commit>.<project>.pages.dev`) are pattern-based — handle by allowing a glob (`https://*.<client>.pages.dev`) only for clients who opt in. The default of "production canonical only" is the simplest and safest starting point.

**Localhost.** Never add a `localhost:*` entry to `client_branch_policy` for any client. Local development uses Sveltia's `local_backend` mode, which routes through a local proxy on the developer's machine — the Worker is not in that path. If the local proxy isn't running, Sveltia falls through to the Worker (via `api_root` / `base_url`), which rejects. That's the intended fail-loud behaviour.

**Custom `Origin` headers.** The `Origin` header is set by the browser and cannot be spoofed by JavaScript running on a page. A malicious actor would need to control the actual hosting origin to impersonate it — at which point they have bigger leverage than the CMS. The Worker MAY additionally validate `Origin` matches a known TLS certificate fingerprint for high-security clients, but this is out of scope for v1.

**API direct calls.** A client with a leaked editor token could `curl` the Worker directly with any `Origin`. The Worker SHOULD log such requests with high salience and MAY add rate limiting per `editor_id`. Token rotation is the primary defence; branch policy is secondary defence.

**Cross-branch reads.** A logged-in editor on production can be authorised to read content from `dev` (e.g., to preview an in-progress draft pulled across). Reads are not branch-gated. If read isolation is needed, add a separate `read_branches` column or a second policy table.

---

## 7. Provisioning interface

Adding/removing rows is a Worker-admin concern, not a client-facing one. Two interfaces:

1. **CLI** — a small `wrangler`-driven script in `myai4/auth-worker` that takes `(client_id, origin, branch)` and writes the row. Used during onboarding and when a client's branch policy changes.
2. **Admin UI** (future) — a private admin page on the Worker, gated by MyAI4 staff credentials, that lists all clients and lets admins toggle entries. Not needed for v1.

Client-side `myai4-site.json::branchPolicy` is informational/aspirational — it tells `build-admin-config.mjs` which branches to generate configs for. It is NOT trusted by the Worker. The two records SHOULD be kept in sync as a matter of operational hygiene; mismatch produces silent rejections that show up only in audit logs.

---

## 8. Rollout

The Worker SHOULD ship this policy enabled by default for all clients from day one. There is no "policy off" mode. Clients are added to the policy table during onboarding; until they have at least one row, all their writes are rejected (fail-closed).

The current parish site (`christ-the-king-eastbourne`) needs one row inserted before its `/admin` becomes write-functional:

```sql
INSERT INTO client_branch_policy VALUES
  ('christ-the-king-eastbourne', 'https://christthekingeastbourne.org', 'main');
```

---

## 9. Future extensions (not v1)

- **Editorial workflow.** When a client adopts Sveltia's editorial workflow (PR-based publishing), writes target ephemeral `cms/` branches. Policy should accept `cms/*` from the production origin and gate the merge-to-main step separately.
- **Per-collection policy.** Some clients may want different editors writing to different content folders. Extend the policy table with `path_prefix` and check against the request's target file.
- **Time-windowed permissions.** Allow editors to push content only during certain hours (e.g., not during a code freeze). Adds a `valid_from`/`valid_until` pair to the policy table.
- **Multi-region origins.** A client with regional sites (e.g., `example.com`, `example.fr`) committing to per-region branches.

These belong in v2 once a client actually needs them. Don't pre-build.
