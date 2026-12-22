// The whole website: one page with a name, a grid of pictures and a footer.
// Used by both the live preview and the export. Links are relative, so the
// exported site works at a domain root or in a subfolder.
import { SIZES } from './store.mjs';
import { FONTS } from './fonts.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function tile(photo, i) {
  const width = (px) => Math.round(Math.min(photo.w, px, (px * 1.5 * photo.w) / photo.h));
  const srcset = Object.entries(SIZES).map(([s, px]) => `photos/${photo.id}-${s}.webp ${width(px)}w`).join(', ');
  // Pictures keep their own shape; see .photos in site.css for how rows are filled.
  const ratio = photo.w / photo.h;
  const sizes = `(max-width: 640px) 100vw, ${Math.min(100, Math.round(ratio * 45))}vw`;
  return `<a href="photos/${photo.id}-l.webp" style="--ratio: ${ratio.toFixed(4)}" data-caption="${esc(photo.caption)}"><img src="photos/${photo.id}-m.webp" srcset="${srcset}" sizes="${sizes}" width="${photo.w}" height="${photo.h}" alt="${esc(photo.caption || `Photo ${i + 1}`)}"${i < 3 ? '' : ' loading="lazy"'} decoding="async"></a>`;
}

const family = (name) => `'${name}', ${FONTS[name].fallback}`;

export function render(site) {
  const links = site.links.split('\n').map((l) => l.trim().match(/^(.*?):\s*(https?:\/\/\S+)$/i)).filter(Boolean)
    .map((m) => `<a href="${esc(m[2])}" target="_blank" rel="noopener">${esc(m[1])}</a>`);
  if (site.email) links.unshift(`<a href="mailto:${esc(site.email)}">${esc(site.email)}</a>`);
  // Google Analytics, only if a valid measurement ID has been set in the editor.
  const ga = /^G-[A-Z0-9]{4,20}$/.test(site.analytics) ? site.analytics : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc([site.name, site.tagline].filter(Boolean).join(' — '))}</title>
<meta name="description" content="${esc([site.name, site.tagline].filter(Boolean).join(', '))}">
<link rel="icon" href="data:,">
<link rel="stylesheet" href="assets/site.css">
<script src="assets/site.js" defer></script>${ga ? `
<script src="assets/analytics.js" data-id="${ga}" defer></script>` : ''}
</head>
<body style="--name: ${esc(site.color)}; --name-font: ${family(site.nameFont)}; --name-weight: ${FONTS[site.nameFont].weight}; --text-font: ${family(site.textFont)}">
<header>
  <h1>${esc(site.name)}</h1>
  ${site.tagline ? `<p>${esc(site.tagline)}</p>` : ''}
</header>
<main class="photos">
${site.photos.map(tile).join('\n')}
</main>
<footer>
  <p>© ${new Date().getFullYear()} ${esc(site.name)}</p>
  ${links.length ? `<nav aria-label="Contact">${links.join('')}</nav>` : ''}
  ${ga ? '<button id="cookie-settings" type="button">Cookies</button>' : ''}
</footer>
${ga ? `<section id="cookies" aria-label="Cookies" hidden>
  <p>Can I use Google Analytics cookies to count visits to this site? <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener">How Google uses this data</a></p>
  <div><button type="button" value="yes">Yes, that’s fine</button><button type="button" value="no">No thanks</button></div>
</section>` : ''}
<dialog aria-label="Photo">
  <button class="close" aria-label="Close">×</button>
  <button class="prev" aria-label="Previous photo">‹</button>
  <figure><img alt=""><figcaption></figcaption></figure>
  <button class="next" aria-label="Next photo">›</button>
</dialog>
</body>
</html>
`;
}
