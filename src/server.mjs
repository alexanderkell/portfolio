// Local preview + admin. Listens on this computer only, so it has no login.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import * as store from './store.mjs';
import { render } from './render.mjs';
import { FONTS } from './fonts.mjs';
import { build } from './build.mjs';

const PORT = Number(process.env.PORT) || 4321;
const MAX_UPLOAD = 200 * 1024 * 1024;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const fail = (status, message) => Object.assign(new Error(message), { status });

async function body(req, max) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > max) throw fail(413, 'That file is too large (200 MB limit).');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
async function json(req) {
  try { return JSON.parse(await body(req, 5e6)); } catch (e) { throw e.status ? e : fail(400, 'Invalid data'); }
}

async function api(req, route) {
  // The custom header stops other websites open in your browser from calling this.
  if (req.method !== 'GET' && req.headers['x-admin'] !== '1') throw fail(403, 'Forbidden');
  const key = `${req.method} ${route}`;
  if (key === 'GET state') return store.load();
  if (key === 'GET fonts') return FONTS;
  if (key === 'PUT site') return store.save(await json(req));
  if (key === 'POST photos') return store.addPhoto(await body(req, MAX_UPLOAD));
  if (key === 'POST export') return build();
  throw fail(404, 'Not found');
}

async function file(res, base, rel) {
  const full = path.join(base, rel);
  if (!full.startsWith(base + path.sep)) throw fail(404, 'Not found');
  const data = await fs.readFile(full).catch(() => { throw fail(404, 'Not found'); });
  res.writeHead(200, { 'content-type': TYPES[path.extname(full)] || 'application/octet-stream', 'cache-control': base === store.PHOTOS ? 'max-age=31536000' : 'no-cache' });
  res.end(data);
}

const server = http.createServer(async (req, res) => {
  let isApi = false;
  try {
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) throw fail(403, 'Forbidden');
    const url = new URL(req.url, 'http://localhost');
    const p = decodeURIComponent(url.pathname).slice(1);
    if ((isApi = p.startsWith('api/'))) {
      const data = JSON.stringify(await api(req, p.slice(4)));
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      return res.end(data);
    }
    if (p.startsWith('assets/')) return await file(res, path.join(store.ROOT, 'public'), p.slice(7));
    if (p.startsWith('photos/')) return await file(res, store.PHOTOS, p.slice(7));
    if (p === 'admin/') return await file(res, path.join(store.ROOT, 'admin'), 'index.html');
    if (p.startsWith('admin/')) return await file(res, path.join(store.ROOT, 'admin'), p.slice(6));
    if (p === 'admin') { res.writeHead(302, { location: '/admin/' }); return res.end(); }
    if (p) throw fail(404, 'Page not found');
    const html = render(await store.load());
    res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' });
    res.end(html);
  } catch (e) {
    if (!e.status) console.error(e);
    res.writeHead(e.status || 500, { 'content-type': isApi ? 'application/json' : 'text/plain' });
    res.end(isApi ? JSON.stringify({ error: e.message }) : e.message);
  }
});

server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use. The portfolio may already be running: http://localhost:${PORT}/admin/` : e);
  process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`\n  Edit your portfolio:  http://localhost:${PORT}/admin/\n  View your website:    http://localhost:${PORT}/\n`);
  if (process.argv.includes('--open') && process.platform === 'darwin') execFile('/usr/bin/open', [`http://localhost:${PORT}/admin/`]);
});
