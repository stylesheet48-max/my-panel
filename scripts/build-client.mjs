import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { build, stop } from 'esbuild-wasm';
import { createNodeFsPlugin } from './esbuild-node-fs-plugin.mjs';

const outDir = path.resolve('dist', 'public');
const assetsDir = path.join(outDir, 'assets');
const iconsDir = path.join(outDir, 'icons');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(assetsDir, { recursive: true });
fs.mkdirSync(iconsDir, { recursive: true });

// Pure Node PNG generator for crisp Rose-Pink -> Purple -> Cyan MY PANEL App Icons (zero native deps)
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tag = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([tag, data])), 0);
  return Buffer.concat([len, tag, data, crcBuf]);
}

function generateAppIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const corner = size * 0.22;

  const inLayerDiamond = (nx, ny, dyOffset, halfW, halfH) => {
    const dx = Math.abs(nx - 0.5);
    const dy = Math.abs(ny - (0.5 + dyOffset));
    return dx / halfW + dy / halfH <= 1;
  };

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter type 0
    for (let x = 0; x < size; x += 1) {
      const idx = rowStart + 1 + x * 4;
      // Rounded square mask check
      const rx = Math.max(0, Math.abs(x + 0.5 - cx) - (size / 2 - corner));
      const ry = Math.max(0, Math.abs(y + 0.5 - cy) - (size / 2 - corner));
      const dist = Math.hypot(rx, ry);
      if (dist > corner) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      const t = (x + y) / (2 * size);
      // Gradient: Rose Pink (#ec4899) -> Purple (#a855f7) -> Cyan (#06b6d4)
      let r, g, b;
      if (t < 0.5) {
        const k = t * 2;
        r = Math.round(236 + (168 - 236) * k);
        g = Math.round(72 + (85 - 72) * k);
        b = Math.round(153 + (247 - 153) * k);
      } else {
        const k = (t - 0.5) * 2;
        r = Math.round(168 + (6 - 168) * k);
        g = Math.round(85 + (182 - 85) * k);
        b = Math.round(247 + (212 - 247) * k);
      }

      // Draw crisp 3-stack prism diamond mark in white
      const nx = x / size;
      const ny = y / size;
      const topFilled = inLayerDiamond(nx, ny, -0.13, 0.25, 0.11);
      const midBand = inLayerDiamond(nx, ny, 0.0, 0.25, 0.11) && !inLayerDiamond(nx, ny, -0.025, 0.2, 0.08);
      const botBand = inLayerDiamond(nx, ny, 0.13, 0.25, 0.11) && !inLayerDiamond(nx, ny, 0.105, 0.2, 0.08);
      if (topFilled || midBand || botBand) {
        r = 255;
        g = 255;
        b = 255;
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

try {
  await build({
    absWorkingDir: process.cwd(),
    entryPoints: [path.resolve('src', 'main.tsx')],
    bundle: true,
    minify: true,
    sourcemap: false,
    format: 'esm',
    target: ['es2020'],
    outdir: assetsDir,
    entryNames: 'app-[hash]',
    assetNames: '[name]-[hash]',
    plugins: [createNodeFsPlugin(false)],
    define: {
      'process.env.NODE_ENV': '"production"',
    },
    jsx: 'automatic',
  });
} finally {
  await stop();
}

const builtFiles = fs.readdirSync(assetsDir);
const jsFile = builtFiles.find((f) => f.startsWith('app-') && f.endsWith('.js'));
const cssFile = builtFiles.find((f) => f.startsWith('app-') && f.endsWith('.css'));

if (!jsFile) {
  throw new Error('Client JS bundle was not generated');
}

fs.writeFileSync(path.join(iconsDir, 'icon-192.png'), generateAppIconPng(192));
fs.writeFileSync(path.join(iconsDir, 'icon-512.png'), generateAppIconPng(512));

const manifest = {
  id: '/overview',
  name: 'MY PANEL — Video & Monetization Platform',
  short_name: 'MY PANEL',
  description: 'Self-hosted Video Management, Private YouTube Uploader & Telegram Monetization Dashboard',
  start_url: '/overview',
  scope: '/',
  display: 'standalone',
  orientation: 'portrait-primary',
  background_color: '#ffd6ec',
  theme_color: '#ec4899',
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
  ],
};
fs.writeFileSync(path.join(outDir, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2), 'utf8');

const swCode = `const CACHE_NAME = 'my-panel-shell-v2';
const SHELL_ASSETS = ['/overview', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.pathname.startsWith('/api/') || event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((resp) => {
        if (resp && resp.status === 200 && url.origin === self.location.origin) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone)).catch(() => undefined);
        }
        return resp;
      })
      .catch(() => caches.match(event.request))
  );
});
`;
fs.writeFileSync(path.join(outDir, 'sw.js'), swCode, 'utf8');

const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#ec4899" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="MY PANEL" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <link rel="icon" type="image/png" href="/icons/icon-192.png" />
    <link rel="apple-touch-icon" href="/icons/icon-192.png" />
    <title>MY PANEL — Offline-First Hybrid Control Panel</title>
    ${cssFile ? `<link rel="stylesheet" href="/assets/${cssFile}" />` : ''}
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/assets/${jsFile}"></script>
  </body>
</html>
`;

fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
console.log(`Built client bundle + PWA WebAPK assets in ${outDir} (${jsFile}${cssFile ? ', ' + cssFile : ''})`);
