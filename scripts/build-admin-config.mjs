#!/usr/bin/env node
// Generates public/admin/config.yml per environment.
//
// Inputs:
//   - myai4-site.json (per-client repo, auth worker URLs, site URL, branchPolicy)
//   - WORKERS_CI_BRANCH or CF_PAGES_BRANCH env vars (CI build branch)
//   - --local CLI flag (force local-dev mode)
//   - --local-worker CLI flag (point CMS at a locally-running auth worker)
//
// Backend shape: Sveltia uses the standard `github` backend, with OAuth and
// API requests routed through the MyAI4 Auth Worker:
//   - base_url       → worker root (handles OAuth-style login at /auth)
//   - auth_endpoint  → "auth" (relative path joined to base_url)
//   - api_root       → worker /git/ (proxies GitHub Contents API on the
//                      editor's behalf; this is where branch policy is enforced)
//
// Output modes:
//   1. CI build, branch listed in branchPolicy → branch: <mapped>
//   2. CI build, branch NOT in branchPolicy   → branch: main
//                                               (worker rejects writes from
//                                                non-prod origins — this config
//                                                is intentionally inert)
//   3. Local dev (--local)                    → no local_backend; same GitHub backend
//   4. Local-worker (--local-worker)          → auth rewritten to a locally-running
//                                               wrangler dev (default 127.0.0.1:8787)
//
// The generated file is gitignored. Source of truth is this script + myai4-site.json.
//
// Test hooks (used by tests/build-admin-config.test.ts; not for production use):
//   - MYAI4_SITE_CONFIG_PATH       override input fixture path
//   - MYAI4_ADMIN_CONFIG_OUT_PATH  override output path
// `resolveBuildPlan` and `renderConfig` are also exported for direct unit testing.

import { execSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import process from 'node:process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_SITE_CONFIG_PATH = path.join(ROOT, 'myai4-site.json');
const DEFAULT_OUTPUT_PATH = path.join(ROOT, 'public', 'admin', 'config.yml');
const DEFAULT_LOCAL_WORKER_URL = 'http://127.0.0.1:8787';

/**
 * Pure mode-resolution. Given the parsed site config, the script's argv, and
 * environment signals, decide which mode/branch the generated config should
 * target. Doesn't touch the filesystem or process state — every input is
 * passed in explicitly so tests can cover all four modes without subprocesses.
 *
 * Returns either { site, mode, targetBranch, buildBranch } or { error } where
 * `mode` ∈ { local, local-worker, remote, inert }. In local-worker mode `site`
 * is a shallow copy with `auth` rewritten to point at the local wrangler dev.
 */
export function resolveBuildPlan({
  site,
  argv = [],
  ciBranch = '',
  getCurrentGitBranch = () => null,
  localWorkerUrl,
}) {
  const useLocalWorker = argv.includes('--local-worker');
  const isLocal = argv.includes('--local') || useLocalWorker;

  // CI builds get the branch from Cloudflare's env vars. Local builds derive
  // it from the current git checkout so editors writing while on `dev`
  // commit to dev (when the policy allows it), not main.
  const buildBranch = isLocal ? (getCurrentGitBranch() ?? '') : (ciBranch || '');

  // Treat empty string the same as undefined — env vars cleared via
  // process.env.X = '' should still hit the default.
  const effectiveLocalWorker = localWorkerUrl || DEFAULT_LOCAL_WORKER_URL;

  const resolvedSite = useLocalWorker
    ? {
        ...site,
        auth: {
          baseUrl: effectiveLocalWorker,
          authEndpoint: site.auth?.authEndpoint ?? 'auth',
          apiRoot: `${effectiveLocalWorker}/git/`,
        },
      }
    : site;

  const policyHit = buildBranch && site.branchPolicy?.[buildBranch];

  if (useLocalWorker) {
    return { site: resolvedSite, mode: 'local-worker', targetBranch: policyHit || 'main', buildBranch };
  }
  if (isLocal) {
    return { site: resolvedSite, mode: 'local', targetBranch: policyHit || 'main', buildBranch };
  }
  if (!buildBranch) {
    return {
      error:
        'no build branch detected (WORKERS_CI_BRANCH / CF_PAGES_BRANCH unset). ' +
        'Pass --local for dev mode, or set the env var in CI.',
    };
  }
  if (policyHit) {
    return { site: resolvedSite, mode: 'remote', targetBranch: policyHit, buildBranch };
  }
  return { site: resolvedSite, mode: 'inert', targetBranch: 'main', buildBranch };
}

async function main() {
  const sitePath = process.env.MYAI4_SITE_CONFIG_PATH || DEFAULT_SITE_CONFIG_PATH;
  const outputPath = process.env.MYAI4_ADMIN_CONFIG_OUT_PATH || DEFAULT_OUTPUT_PATH;

  const site = JSON.parse(await readFile(sitePath, 'utf8'));

  const plan = resolveBuildPlan({
    site,
    argv: process.argv,
    ciBranch: process.env.WORKERS_CI_BRANCH || process.env.CF_PAGES_BRANCH,
    getCurrentGitBranch,
    localWorkerUrl: process.env.MYAI4_AUTH_LOCAL_URL,
  });

  if ('error' in plan) {
    console.error(`build-admin-config: ${plan.error}`);
    process.exit(1);
  }

  const yaml = renderConfig(plan);
  await writeFile(outputPath, yaml, 'utf8');

  const { site: resolvedSite, mode, targetBranch, buildBranch } = plan;
  const branchTrace = buildBranch
    ? `${buildBranch} → ${targetBranch}${site.branchPolicy?.[buildBranch] ? '' : ' (no branchPolicy entry — falling back)'}`
    : `(no current branch detected) → ${targetBranch}`;
  const summary = {
    'local-worker': `local-worker mode (auth → ${resolvedSite.auth.baseUrl}, branch ${branchTrace})`,
    local: `local mode (no local_backend, branch ${branchTrace})`,
    remote: `remote mode (branch ${branchTrace})`,
    inert: `inert mode (build branch ${buildBranch} not in branchPolicy → CMS branch main, worker will reject)`,
  }[mode];
  console.log(`build-admin-config: wrote ${path.relative(ROOT, outputPath)} — ${summary}`);
}

function getCurrentGitBranch() {
  try {
    return execSync('git rev-parse --abbrev-ref HEAD', {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

export function renderConfig({ site, mode, targetBranch, buildBranch }) {
  const header = [
    `# AUTO-GENERATED by scripts/build-admin-config.mjs — do not edit by hand.`,
    `# Source of truth: myai4-site.json + that script.`,
    `# Mode: ${mode}${buildBranch ? ` (build branch: ${buildBranch})` : ''}`,
    ``,
  ].join('\n');

  // Omit local_backend in all modes — Sveltia connects via the configured
  // GitHub backend through the auth worker; see README for local vs
  // local-worker (`npm run dev:worker`).
  const localBackend = '';

  const siteUrl = (mode === 'local' || mode === 'local-worker')
    ? 'http://localhost:4321'
    : site.siteUrl;

  const backend = [
    `backend:`,
    `  name: github`,
    `  repo: ${site.repo}`,
    `  branch: ${targetBranch}`,
    `  base_url: ${site.auth.baseUrl}`,
    `  auth_endpoint: ${site.auth.authEndpoint}`,
    `  api_root: ${site.auth.apiRoot}`,
    ``,
  ].join('\n');

  const meta = [
    `media_folder: public/uploads`,
    `public_folder: /uploads`,
    ``,
    `site_url: ${siteUrl}`,
    `display_url: ${siteUrl}`,
    `locale: en`,
    `publish_mode: simple`,
    ``,
  ].join('\n');

  const collections = renderCollections(site);

  return header + localBackend + backend + meta + collections;
}

export function renderCollections(site) {
  const tagOptions = site.content?.tagOptions ?? [];
  const tagsField = tagOptions.length > 0
    ? `      - label: Tags
        name: tags
        widget: select
        multiple: true
        required: false
        default: []
        options: [${tagOptions.join(', ')}]`
    : `      - label: Tags
        name: tags
        widget: list
        required: false
        default: []`;

  return `collections:
  - name: homepage
    label: Homepage
    files:
      - name: index
        label: Homepage Settings
        file: src/content/homepage/index.json
        fields:
          - label: "Parish groups (Get Involved)"
            name: groups
            widget: list
            required: false
            summary: '{{fields.title}}'
            hint: 'Cards on the home page. Upload an image per card or leave empty for the themed icon banner.'
            fields:
              - { label: Title, name: title, widget: string, required: true }
              - { label: Description, name: description, widget: text, required: true }
              - label: Icon style
                name: icon
                widget: select
                required: true
                default: prayer
                options: [prayer, charity, ordinariate, youth]
                hint: 'Shows when no image is set.'
              - { label: Image, name: imageSrc, widget: image, required: false }
              - { label: "Image description (alt text)", name: imageAlt, widget: string, required: false }
              - { label: Contact email, name: contact, widget: string, required: false }
              - { label: Link URL, name: linkHref, widget: string, required: false }
              - { label: Link button label, name: contactLabel, widget: string, required: false }

  - name: siteSettings
    label: Site Settings
    files:
      - name: index
        label: Site Settings
        file: src/content/siteSettings/index.json
        fields:
          - { label: "Logo (Light Mode)", name: logoLight, widget: image, required: false, hint: "Shown in header on light theme. Recommended: 180x60px or similar ratio." }
          - { label: "Logo (Dark Mode)", name: logoDark, widget: image, required: false, hint: "Shown in header on dark theme. Recommended: 180x60px or similar ratio." }
          - label: Posts Per Page
            name: postsPerPage
            widget: number
            value_type: int
            min: 1
            max: 20
            default: 5
            hint: "Controls how many posts are shown per page on the Latest page. Admins can change this at any time."
          - label: Google Calendar ID
            name: calendarId
            widget: string
            required: true
            hint: "The full calendar ID (looks like 'abc123…@group.calendar.google.com'). Find it in Google Calendar → Settings → Integrate calendar → Calendar ID."

  - name: posts
    label: Posts
    label_singular: Post
    folder: src/content/posts
    create: true
    delete: true
    extension: md
    format: frontmatter
    slug: "{{year}}-{{month}}-{{day}}-{{slug}}"
    fields:
      - { label: Title, name: title, widget: string, required: true }
      - { label: Date, name: date, widget: datetime, required: true }
${tagsField}
      - { label: Image, name: image, widget: image, required: false, hint: "Shown on the individual post page only (not on Latest). jpg, png, webp, etc." }
      - { label: Attachment, name: attachment, widget: file, required: false, hint: "Optional file (PDF, image, document, etc.)" }
      - label: Status
        name: status
        widget: select
        default: published
        options: [draft, published, archived]
        hint: "Drafts are hidden. Published and archived non-newsletter posts are shown on the Latest page with pagination."
      - { label: Body, name: body, widget: markdown, required: true }
`;
}

// Only run as a CLI when invoked directly (allows tests to import the module).
const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  main().catch((err) => {
    console.error('build-admin-config: FAILED:', err);
    process.exit(1);
  });
}
