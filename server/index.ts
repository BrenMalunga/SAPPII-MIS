import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { userFromToken } from './auth.ts';
import { loadEnv } from './env.ts';
import { HttpError, clientIp, match, parseCookies, readJson, send, type Ctx } from './http.ts';
import { COOKIE } from './routes/auth.ts';
import './routes/admin.ts';
import './routes/resources.ts';
import './routes/roles.ts';
import './routes/users.ts';

loadEnv();

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'web', 'dist');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.map': 'application/json',
};
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self' data:; frame-ancestors 'none'",
};

function serveStatic(pathname: string, res: import('node:http').ServerResponse) {
  const safe = normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let file = join(root, safe);
  if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html');
  if (!existsSync(file)) {
    send(res, 503, 'The web pages have not been built yet. Run: npm run build', { 'Content-Type': 'text/plain; charset=utf-8' });
    return;
  }
  const isAsset = /\/assets\//.test(file);
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
    ...SECURITY_HEADERS,
  });
  createReadStream(file).pipe(res);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const method = req.method ?? 'GET';
  if (!url.pathname.startsWith('/api/')) {
    if (method !== 'GET' && method !== 'HEAD') return send(res, 405, { error: 'Method not allowed.' });
    return serveStatic(url.pathname, res);
  }
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  try {
    const m = match(method, url.pathname);
    if (!m) throw new HttpError(404, 'Not found.');
    // Changes must come from our own pages (blocks cross-site form posts).
    if (method !== 'GET' && req.headers['x-requested-with'] !== 'mis') throw new HttpError(403, 'Request refused.');
    const ctx: Ctx = {
      req, res, url, params: m.params, ip: clientIp(req),
      user: await userFromToken(parseCookies(req.headers.cookie)[COOKIE]),
      body: method === 'GET' || method === 'DELETE' ? {} : await readJson(req),
    };
    const out = await m.handler(ctx);
    if (out !== undefined && !res.headersSent) send(res, 200, out);
  } catch (e) {
    if (res.headersSent) return res.end();
    if (e instanceof HttpError) return send(res, e.status, { error: e.message, fields: e.fields });
    console.error(e);
    send(res, 500, { error: 'Something went wrong on the server. The error has been logged.' });
  }
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => console.log(`SAPP II MIS running on http://localhost:${port}`));
