import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const EXTS = ['', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.json', '.css'];

function resolveFile(basePath) {
  for (const ext of EXTS) {
    const candidate = basePath + ext;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  if (fs.existsSync(basePath) && fs.statSync(basePath).isDirectory()) {
    for (const ext of ['.tsx', '.ts', '.jsx', '.js', '.mjs']) {
      const idx = path.join(basePath, 'index' + ext);
      if (fs.existsSync(idx) && fs.statSync(idx).isFile()) {
        return idx;
      }
    }
  }
  return null;
}

function resolvePackageSubpath(pkgName, subPath, fromDir) {
  let dir = fromDir;
  while (true) {
    const pkgDir = path.join(dir, 'node_modules', pkgName);
    if (fs.existsSync(pkgDir)) {
      const pkgJsonPath = path.join(pkgDir, 'package.json');
      if (subPath) {
        const direct = resolveFile(path.join(pkgDir, subPath));
        if (direct) return direct;
      }
      if (fs.existsSync(pkgJsonPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
        const exportsField = pkg.exports;
        const key = subPath ? './' + subPath : '.';
        if (exportsField && typeof exportsField === 'object') {
          const entry = exportsField[key];
          const target =
            typeof entry === 'string'
              ? entry
              : entry?.import?.default || entry?.import || entry?.browser || entry?.default;
          if (typeof target === 'string') {
            const resolved = resolveFile(path.join(pkgDir, target));
            if (resolved) return resolved;
          }
        }
        if (!subPath) {
          const entry = pkg.module || pkg.main || 'index.js';
          const resolved = resolveFile(path.join(pkgDir, entry));
          if (resolved) return resolved;
        }
      }
      const req = createRequire(path.join(dir, 'package.json'));
      try {
        return req.resolve(subPath ? `${pkgName}/${subPath}` : pkgName);
      } catch {
        // continue upward
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

export function createNodeFsPlugin(externalNodeBuiltins = false) {
  return {
    name: 'node-fs-resolver',
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (externalNodeBuiltins && args.path.startsWith('node:')) {
          return { path: args.path, external: true };
        }

        const resolveDir = args.resolveDir || (args.importer ? path.dirname(args.importer) : process.cwd());

        if (path.isAbsolute(args.path)) {
          const found = resolveFile(args.path);
          if (found) return { path: found, namespace: 'node-fs' };
        }

        if (args.path.startsWith('./') || args.path.startsWith('../')) {
          const found = resolveFile(path.resolve(resolveDir, args.path));
          if (found) return { path: found, namespace: 'node-fs' };
        }

        // Bare package import
        const parts = args.path.split('/');
        const pkgName = args.path.startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0];
        const subPath = args.path.startsWith('@') ? parts.slice(2).join('/') : parts.slice(1).join('/');
        const foundPkg = resolvePackageSubpath(pkgName, subPath, resolveDir);
        if (foundPkg) return { path: foundPkg, namespace: 'node-fs' };

        return null;
      });

      build.onLoad({ filter: /.*/, namespace: 'node-fs' }, (args) => {
        const ext = path.extname(args.path).toLowerCase();
        const contents = fs.readFileSync(args.path);
        const loaderMap = {
          '.ts': 'ts',
          '.tsx': 'tsx',
          '.js': 'js',
          '.mjs': 'js',
          '.jsx': 'jsx',
          '.json': 'json',
          '.css': 'css',
          '.woff2': 'file',
          '.woff': 'file',
          '.svg': 'file',
          '.png': 'file',
          '.jpg': 'file',
        };
        return {
          contents,
          loader: loaderMap[ext] || 'js',
          resolveDir: path.dirname(args.path),
        };
      });
    },
  };
}
