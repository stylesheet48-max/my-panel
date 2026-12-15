import path from 'node:path';
import { build, stop } from 'esbuild-wasm';
import { createNodeFsPlugin } from './esbuild-node-fs-plugin.mjs';

try {
  await build({
    entryPoints: [path.resolve('server', 'index.ts')],
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'esm',
    outfile: 'dist/server.mjs',
    external: ['node:*'],
    plugins: [createNodeFsPlugin(true)],
    banner: {
      js: '// MY PANEL 2.0 Backend API Server\n',
    },
  });

  await build({
    entryPoints: [path.resolve('server', 'frontend-server.ts')],
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'esm',
    outfile: 'dist/frontend.mjs',
    external: ['node:*'],
    plugins: [createNodeFsPlugin(true)],
    banner: {
      js: '// MY PANEL 2.0 Frontend Static & Proxy Server\n',
    },
  });
} finally {
  await stop();
}

console.log('Built dist/server.mjs and dist/frontend.mjs successfully.');
