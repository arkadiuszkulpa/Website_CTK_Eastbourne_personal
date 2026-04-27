// Sets up a self-hosted PDF.js viewer at public/pdfjs/.
// Copies the necessary library files from node_modules/pdfjs-dist along with
// our custom thin viewer template. Idempotent: rebuilds the folder each run.
//
// Runs automatically on `npm install` (postinstall hook). Can also be
// invoked directly: `node scripts/setup-pdfjs.mjs`.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'node_modules', 'pdfjs-dist');
const DEST = path.join(ROOT, 'public', 'pdfjs');
const TEMPLATE = path.join(__dirname, 'pdfjs-viewer.html');

// Files copied from pdfjs-dist into public/pdfjs/. Source paths are relative
// to node_modules/pdfjs-dist; destination paths are flat inside public/pdfjs/
// so the viewer can reference them with simple relative paths.
const FILES = [
  ['build/pdf.mjs', 'pdf.mjs'],
  ['build/pdf.worker.mjs', 'pdf.worker.mjs'],
  ['web/pdf_viewer.mjs', 'pdf_viewer.mjs'],
  ['web/pdf_viewer.css', 'pdf_viewer.css'],
];

async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) await copyDir(s, d);
    else if (entry.isFile()) await fs.copyFile(s, d);
  }
}

async function main() {
  try {
    await fs.access(SRC);
  } catch {
    console.error(`setup-pdfjs: pdfjs-dist not installed at ${SRC} — run \`npm install\` first.`);
    process.exit(1);
  }

  await fs.rm(DEST, { recursive: true, force: true });
  await fs.mkdir(DEST, { recursive: true });

  for (const [from, to] of FILES) {
    await fs.copyFile(path.join(SRC, from), path.join(DEST, to));
  }

  // Icons referenced by pdf_viewer.css for annotation/text-layer chrome.
  const imagesSrc = path.join(SRC, 'web', 'images');
  try {
    await fs.access(imagesSrc);
    await copyDir(imagesSrc, path.join(DEST, 'images'));
  } catch {
    // pdfjs-dist may drop the images folder in future versions; skip silently.
  }

  await fs.copyFile(TEMPLATE, path.join(DEST, 'viewer.html'));

  console.log('setup-pdfjs: viewer ready at public/pdfjs/viewer.html');
}

main().catch((err) => {
  console.error('setup-pdfjs: FAILED:', err);
  process.exit(1);
});
