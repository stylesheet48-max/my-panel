import path from 'node:path';
import { build, stop } from 'esbuild-wasm';
import { createNodeFsPlugin } from './esbuild-node-fs-plugin.mjs';

try {
  await build({
    entryPoints: [path.resolve('worker', 'index.ts')],
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'esm',
    outfile: 'dist/worker.mjs',
    external: ['node:*'],
    plugins: [createNodeFsPlugin(true)],
    banner: {
      js: '// MY PANEL 2.0 Background Automation Worker\n',
    },
  });
} finally {
  await stop();
}

console.log('Built dist/worker.mjs successfully.');
