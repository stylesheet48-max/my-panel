import fs from 'node:fs';
import path from 'node:path';

export function loadEnvFile(envPath = path.resolve(process.cwd(), '.env')): void {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

export function getRuntimeEnv() {
  loadEnvFile();
  return {
    frontendHost: process.env.FRONTEND_HOST || '127.0.0.1',
    frontendPort: Number(process.env.FRONTEND_PORT || 3000),
    backendHost: process.env.BACKEND_HOST || '127.0.0.1',
    backendPort: Number(process.env.BACKEND_PORT || 4000),
    backendUrl: process.env.BACKEND_URL || `http://127.0.0.1:${process.env.BACKEND_PORT || 4000}`,
    frontendOrigin: process.env.FRONTEND_ORIGIN || `http://127.0.0.1:${process.env.FRONTEND_PORT || 3000}`,
    dataDir: path.resolve(process.env.DATA_DIR || path.resolve(process.cwd(), 'panel-data')),
  };
}
