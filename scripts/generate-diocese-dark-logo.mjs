/**
 * Builds public/uploads/arundel-brighton-diocese-dark.png for dark theme.
 * Source: public/uploads/arundel-brighton-diocese.png, or first CLI arg, or download from live site.
 */
import sharp from 'sharp';
import { mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
/** Written under uploads/about/ so the asset can be committed (see .gitignore exception). */
const OUT = join(ROOT, 'public/uploads/about/arundel-brighton-diocese-dark.png');
const DEFAULT_SRC = join(ROOT, 'public/uploads/arundel-brighton-diocese.png');
const LIVE_SRC =
  'https://christthekingeastbourne.org/uploads/arundel-brighton-diocese.png';

async function resolveInputPath() {
  const arg = process.argv[2];
  if (arg) return join(process.cwd(), arg);
  if (existsSync(DEFAULT_SRC)) return DEFAULT_SRC;
  const res = await fetch(LIVE_SRC);
  if (!res.ok) throw new Error(`Fetch ${LIVE_SRC}: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const tmp = join(ROOT, 'tmp-arundel-source.png');
  await sharp(buf).png().toFile(tmp);
  return tmp;
}

async function main() {
  const input = await resolveInputPath();
  const img = sharp(input);
  const meta = await img.metadata();
  const w = meta.width;
  const h = meta.height;
  if (!w || !h) throw new Error('Could not read image dimensions');

  const { data } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

  const out = Buffer.from(data);
  for (let i = 0; i < out.length; i += 4) {
    let r = out[i];
    let g = out[i + 1];
    let b = out[i + 2];
    const a = out[i + 3];
    if (a === 0) continue;

    // Only strip near-paper white (keeps light-gray anti-aliased text edges)
    if (r > 248 && g > 248 && b > 248) {
      out[i + 3] = 0;
      continue;
    }

    // Perceived luminance — wordmark is usually darker than the crest fill
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    // Stronger lift for dark ink (body text, small caps) so it reads on #2A3A2A
    const darkBoost = lum < 160 ? 1 + ((160 - lum) / 160) * 0.52 : 0;
    const lift = 1.32 + darkBoost;
    const biasR = 14 + (lum < 120 ? 18 : 0);
    const biasG = 20 + (lum < 120 ? 14 : 0);
    const biasB = 10 + (lum < 120 ? 8 : 0);

    out[i] = Math.min(255, Math.round(r * lift + biasR));
    out[i + 1] = Math.min(255, Math.round(g * lift + biasG));
    out[i + 2] = Math.min(255, Math.round(b * lift + biasB));
  }

  await mkdir(dirname(OUT), { recursive: true });
  await sharp(out, { raw: { width: w, height: h, channels: 4 } })
    .png({ compressionLevel: 9 })
    .sharpen({ sigma: 0.9, m1: 1.2, m2: 2.5, x1: 2, y2: 10, y3: 20 })
    .toFile(OUT);

  console.log('Wrote', OUT);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
