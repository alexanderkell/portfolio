// Exports the finished site to docs/, the folder GitHub Pages serves.
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, PHOTOS, SIZES, load } from './store.mjs';
import { render } from './render.mjs';

export async function build() {
  const site = await load();
  const tmp = path.join(ROOT, 'docs.tmp');
  const out = path.join(ROOT, 'docs');
  await fs.rm(tmp, { recursive: true, force: true });
  await fs.mkdir(path.join(tmp, 'photos'), { recursive: true });
  await fs.cp(path.join(ROOT, 'public'), path.join(tmp, 'assets'), { recursive: true });
  await fs.writeFile(path.join(tmp, 'index.html'), render(site));
  for (const { id } of site.photos) {
    for (const s of Object.keys(SIZES)) await fs.copyFile(path.join(PHOTOS, `${id}-${s}.webp`), path.join(tmp, 'photos', `${id}-${s}.webp`));
  }
  // static/ holds files for the top of the site, such as CNAME (your domain name).
  await fs.cp(path.join(ROOT, 'static'), tmp, { recursive: true });
  await fs.rm(out, { recursive: true, force: true });
  await fs.rename(tmp, out);
  return { photos: site.photos.length };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`Exported ${(await build()).photos} pictures to docs/`);
}
