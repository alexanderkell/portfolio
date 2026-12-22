// Reads and writes everything in content/: site.json holds your text and the
// list of pictures in order, and content/photos holds the image files.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import readExif from 'exif-reader';
import { FONTS } from './fonts.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CONTENT = path.join(ROOT, 'content');
export const PHOTOS = path.join(CONTENT, 'photos');
const TRASH = path.join(CONTENT, '.trash');

export const SIZES = { l: 2400, m: 1200, s: 600 };

const DEFAULTS = { name: 'Your Name', tagline: 'Photographer', color: '#e8c5c5', email: '', links: '', analytics: '', nameFont: 'Bodoni Moda', textFont: 'David Libre', order: 'newest', photos: [] };

const str = (v) => (typeof v === 'string' ? v : '');
const newId = () => randomBytes(6).toString('hex');

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(path.join(CONTENT, file), 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return fallback;
    throw new Error(`content/${file} could not be read: ${e.message}`);
  }
}

async function writeJson(file, data) {
  const target = path.join(CONTENT, file);
  await fs.mkdir(CONTENT, { recursive: true });
  await fs.writeFile(`${target}.tmp`, JSON.stringify(data, null, 2) + '\n');
  await fs.rename(`${target}.tmp`, target);
}

// `taken` is the camera's local time, like 2024-05-01T18:30:00, or '' if unknown.
const cleanPhoto = (p) => (p && /^[a-f0-9]{12}$/.test(p.id)
  ? { id: p.id, w: Number(p.w) || 1, h: Number(p.h) || 1, caption: str(p.caption), taken: /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(p.taken) ? p.taken : '' } : null);

export const load = async () => ({ ...DEFAULTS, ...await readJson('site.json', {}) });

// Saves run one at a time so two quick ones can't overwrite each other.
let queue = Promise.resolve();
export function save(input) {
  const run = queue.then(async () => {
    if (!Array.isArray(input?.photos)) throw Object.assign(new Error('Reload this page, then try again.'), { status: 400 });
    const old = await load();
    const site = {
      name: str(input.name), tagline: str(input.tagline),
      color: /^#[0-9a-f]{6}$/i.test(input.color) ? input.color : DEFAULTS.color,
      email: str(input.email).trim(), links: str(input.links),
      analytics: str(input.analytics ?? old.analytics).trim().toUpperCase(),
      nameFont: Object.hasOwn(FONTS, input.nameFont) ? input.nameFont : old.nameFont,
      textFont: Object.hasOwn(FONTS, input.textFont) ? input.textFont : old.textFont,
      order: input.order === 'own' ? 'own' : 'newest',
      photos: input.photos.map((p) => cleanPhoto({ taken: old.photos.find((o) => o.id === p?.id)?.taken, ...p })).filter(Boolean),
    };
    await writeJson('site.json', site);
    // Removed pictures are kept in content/.trash rather than erased.
    await fs.mkdir(TRASH, { recursive: true });
    for (const { id } of old.photos.filter((o) => !site.photos.some((p) => p.id === o.id))) {
      for (const s of Object.keys(SIZES)) {
        await fs.rename(path.join(PHOTOS, `${id}-${s}.webp`), path.join(TRASH, `${id}-${s}.webp`)).catch(() => {});
      }
    }
    return site;
  });
  queue = run.catch(() => {});
  return run;
}

// sharp reads JPEG, PNG, WebP, TIFF, AVIF. For iPhone HEIC and many camera RAW
// files, macOS's own converter is used first.
async function decode(buffer) {
  const read = async (data) => ({
    image: await sharp(data).rotate().toColourspace('srgb').png({ compressionLevel: 0 }).toBuffer(),
    taken: await dateTaken(data),
  });
  try {
    return await read(buffer);
  } catch (err) {
    if (process.platform !== 'darwin') throw err;
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'portfolio-'));
    try {
      await fs.writeFile(path.join(dir, 'in'), buffer);
      await promisify(execFile)('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '95', path.join(dir, 'in'), '--out', path.join(dir, 'out.jpg')]);
      return await read(await fs.readFile(path.join(dir, 'out.jpg')));
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
}

// Only the capture date counts. The plain "DateTime" tag is when a file was last edited.
async function dateTaken(data) {
  try {
    const { Photo } = readExif((await sharp(data).metadata()).exif);
    const date = Photo?.DateTimeOriginal || Photo?.DateTimeDigitized;
    return date.getUTCFullYear() > 1900 ? date.toISOString().slice(0, 19) : '';
  } catch {
    return '';
  }
}

// Finds a picture that is already on the site, so dropping an original in again
// fills in its date instead of adding it twice.
const fingerprint = (input) => sharp(input).resize(32, 32, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer();
async function findExisting(small, info, taken) {
  const print = await fingerprint(small);
  let best = null;
  let bestDiff = 3; // average difference per colour value, out of 255
  for (const p of (await load()).photos) {
    const sameShape = Math.abs((p.w / p.h) / (info.width / info.height) - 1) < 0.01;
    if (!sameShape || (p.taken && p.taken !== taken)) continue;
    const other = await fingerprint(path.join(PHOTOS, `${p.id}-s.webp`)).catch(() => null);
    if (!other) continue;
    const diff = print.reduce((sum, v, i) => sum + Math.abs(v - other[i]), 0) / print.length;
    if (diff < bestDiff) { best = p; bestDiff = diff; }
  }
  return best;
}

// Saves three web sizes. The files carry no metadata (such as GPS location);
// only the date taken is kept, in site.json.
export async function addPhoto(buffer) {
  let image;
  let taken;
  try {
    ({ image, taken } = await decode(buffer));
  } catch {
    throw Object.assign(new Error('This file could not be read as a photo. Try a JPEG or PNG.'), { status: 415 });
  }
  const resized = {};
  for (const [size, px] of Object.entries(SIZES)) {
    resized[size] = await sharp(image)
      .resize({ width: px, height: Math.round(px * 1.5), fit: 'inside', withoutEnlargement: true })
      .webp({ quality: size === 'l' ? 84 : 80 })
      .toBuffer({ resolveWithObject: true });
  }
  const { info } = resized.l;
  const existing = await findExisting(resized.s.data, info, taken);
  if (existing) return { ...existing, taken: existing.taken || taken, existing: true };

  await fs.mkdir(PHOTOS, { recursive: true });
  const id = newId();
  for (const size of Object.keys(SIZES)) await fs.writeFile(path.join(PHOTOS, `${id}-${size}.webp`), resized[size].data);
  return { id, w: info.width, h: info.height, caption: '', taken };
}
