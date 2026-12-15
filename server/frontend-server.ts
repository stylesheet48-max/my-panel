import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { getRuntimeEnv } from './env.ts';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

/**
 * Independent Frontend Process (Default port 3000).
 * Serves static SPA assets and proxies /api/* requests to the separate Backend process (Default port 4000).
 */
export function createFrontendServer(
  publicDir = path.resolve(process.cwd(), 'dist', 'public'),
  backendUrl = getRuntimeEnv().backendUrl
): http.Server {
  const backend = new URL(backendUrl);

  return http.createServer((req, res) => {
    const reqUrl = req.url || '/';
    if (reqUrl.startsWith('/api/')) {
      const proxyReq = http.request(
        {
          hostname: backend.hostname,
          port: backend.port || 4000,
          path: reqUrl,
          method: req.method,
          headers: { ...req.headers, host: backend.host },
        },
        (proxyRes) => {
          res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
          proxyRes.pipe(res);
        }
      );

      proxyReq.on('error', (err) => {
        res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: `Backend unreachable at ${backendUrl}: ${err.message}` }));
      });
      req.pipe(proxyReq);
      return;
    }

    const pathname = new URL(reqUrl, 'http://127.0.0.1').pathname;
    const safeRel = path.normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.[/\\])+/, '');
    let filePath = path.join(publicDir, safeRel);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(publicDir, 'index.html');
    }
    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Frontend bundle not found. Run pnpm build:frontend first.');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const headers: Record<string, string> = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    };
    if (ext === '.html' || safeRel.endsWith('sw.js') || ext === '.webmanifest') {
      headers['Cache-Control'] = 'no-cache';
    }
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain || process.argv[1]?.endsWith('frontend.mjs')) {
  const env = getRuntimeEnv();
  const srv = createFrontendServer(path.resolve(process.cwd(), 'dist', 'public'), env.backendUrl);
  srv.listen(env.frontendPort, env.frontendHost, () => {
    console.log(`MY PANEL Frontend listening on http://${env.frontendHost}:${env.frontendPort} -> API ${env.backendUrl}`);
  });
}
