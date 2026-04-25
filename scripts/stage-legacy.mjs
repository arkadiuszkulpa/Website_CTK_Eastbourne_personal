// Copies the recovered ChristTheKingEastbourne.org archive (under
// scraped_website/site/) into dist/legacy/ as a post-build step, and
// rewrites all root-relative URLs ("/foo") to "/legacy/foo" so the
// archive serves correctly under the /legacy/ prefix.
//
// Tina (public/admin/) and Astro pages (src/pages/*) are untouched —
// this script is the only integration point for the recovered site.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'scraped_website', 'site');
const DEST = path.join(ROOT, 'dist', 'legacy');

const PREFIX = '/legacy';

const REWRITE_EXTS = new Set(['.html', '.htm', '.css', '.svg']);

// Replace root-relative URLs that don't already start with /legacy.
// Skips:
//   - protocol URLs (http://, https://, //, data:, mailto:, tel:, javascript:)
//   - anchor-only URLs (#foo)
//   - already-prefixed /legacy paths
const URL_REWRITES = [
  // href="/path" / src="/path" / action="/path" / data-src="/path" etc.
  {
    pattern: /(\b(?:href|src|action|data-src|data-lazy-src|poster|formaction)\s*=\s*)(["'])(\/(?!legacy(?:\/|$))[^"']*)\2/gi,
    replace: (_, attr, q, url) => `${attr}${q}${PREFIX}${url}${q}`,
  },
  // srcset="/a 1x, /b 2x" — handle each space-separated URL within a comma list
  {
    pattern: /(\bsrcset\s*=\s*)(["'])([^"']+)\2/gi,
    replace: (_, attr, q, value) => {
      const rewritten = value
        .split(',')
        .map((entry) => {
          const trimmed = entry.trim();
          if (!trimmed) return entry;
          const parts = trimmed.split(/\s+/);
          if (parts[0].startsWith('/') && !parts[0].startsWith('/legacy/') && parts[0] !== '/legacy') {
            parts[0] = PREFIX + parts[0];
          }
          // preserve original leading whitespace
          const leading = entry.match(/^\s*/)[0];
          return leading + parts.join(' ');
        })
        .join(',');
      return `${attr}${q}${rewritten}${q}`;
    },
  },
  // url(/path) and url("/path") inside CSS or inline styles
  {
    pattern: /url\(\s*(["']?)(\/(?!legacy(?:\/|$))[^"')]*)\1\s*\)/gi,
    replace: (_, q, url) => `url(${q}${PREFIX}${url}${q})`,
  },
];

async function rmrf(dir) {
  await fs.rm(dir, { recursive: true, force: true });
}

async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDir(s, d);
    } else if (entry.isFile()) {
      await fs.copyFile(s, d);
    }
  }
}

function rewriteText(text) {
  let out = text;
  for (const { pattern, replace } of URL_REWRITES) {
    out = out.replace(pattern, replace);
  }
  return out;
}

async function rewriteTree(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await rewriteTree(p);
    } else if (entry.isFile() && REWRITE_EXTS.has(path.extname(entry.name).toLowerCase())) {
      const original = await fs.readFile(p, 'utf-8');
      const rewritten = rewriteText(original);
      if (rewritten !== original) {
        await fs.writeFile(p, rewritten, 'utf-8');
      }
    }
  }
}

async function main() {
  // Sanity-check inputs
  try {
    await fs.access(SRC);
  } catch {
    console.error(`stage-legacy: source not found: ${SRC}`);
    process.exit(1);
  }
  try {
    await fs.access(path.join(ROOT, 'dist'));
  } catch {
    console.error('stage-legacy: dist/ not found — run astro build first');
    process.exit(1);
  }

  console.log(`stage-legacy: copying ${path.relative(ROOT, SRC)} -> ${path.relative(ROOT, DEST)}`);
  await rmrf(DEST);
  await copyDir(SRC, DEST);

  console.log('stage-legacy: rewriting URLs to /legacy prefix');
  await rewriteTree(DEST);

  // Tina sanity check — never let this script clobber the admin
  const adminIndex = path.join(ROOT, 'dist', 'admin', 'index.html');
  try {
    await fs.access(adminIndex);
    console.log('stage-legacy: dist/admin/index.html present (Tina admin intact)');
  } catch {
    console.warn('stage-legacy: WARNING — dist/admin/index.html missing. Tina admin may not have been built.');
  }

  console.log('stage-legacy: done');
}

main().catch((err) => {
  console.error('stage-legacy: FAILED:', err);
  process.exit(1);
});
