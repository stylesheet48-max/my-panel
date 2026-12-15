import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { redactSensitiveText } from './security.ts';

export const APP_DATA_DIRS = [
  'app-data',
  'videos',
  'thumbnails',
  'databases',
  'configuration',
  'logs',
  'backups',
  'cache',
  'metadata',
] as const;

export type AppDataDirName = (typeof APP_DATA_DIRS)[number];

export class PathSecurityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PathSecurityError';
  }
}

export class StorageManager {
  public readonly rootDir: string;

  constructor(baseDir: string = process.env.DATA_DIR || path.resolve(process.cwd(), 'panel-data')) {
    this.rootDir = path.resolve(baseDir);
    this.ensureStructure();
  }

  public ensureStructure(): void {
    fs.mkdirSync(this.rootDir, { recursive: true });
    for (const dir of APP_DATA_DIRS) {
      fs.mkdirSync(path.join(this.rootDir, dir), { recursive: true });
    }
  }

  public safeResolve(category: AppDataDirName, ...segments: string[]): string {
    const base = path.resolve(this.rootDir, category);
    const cleaned = segments.map((seg) => {
      if (!seg || seg.includes('\0') || seg.includes('..') || path.isAbsolute(seg)) {
        throw new PathSecurityError(`Unsafe path segment rejected: ${seg}`);
      }
      return seg;
    });
    const resolved = path.resolve(base, ...cleaned);
    if (resolved !== base && !resolved.startsWith(base + path.sep)) {
      throw new PathSecurityError('Path escapes authorized storage root');
    }
    return resolved;
  }

  public atomicWriteFile(targetPath: string, content: string | Buffer): void {
    const dir = path.dirname(targetPath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = path.join(dir, `.${path.basename(targetPath)}.${crypto.randomUUID()}.tmp`);
    fs.writeFileSync(tmpPath, content);
    fs.renameSync(tmpPath, targetPath);
  }

  public atomicWriteJson(targetPath: string, value: unknown): void {
    this.atomicWriteFile(targetPath, JSON.stringify(value, null, 2) + '\n');
  }

  public readJsonSafe<T>(targetPath: string): { ok: true; data: T } | { ok: false; error: string } {
    try {
      const raw = fs.readFileSync(targetPath, 'utf8');
      return { ok: true, data: JSON.parse(raw) as T };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  public appendLog(logName: string, level: 'INFO' | 'WARN' | 'ERROR' | 'SECURITY', message: string, meta?: Record<string, unknown>): void {
    const safeName = logName.replace(/[^a-zA-Z0-9_-]/g, '_');
    const logPath = this.safeResolve('logs', `${safeName}.log`);
    const entry = JSON.stringify({
      ts: new Date().toISOString(),
      level,
      message: redactSensitiveText(message),
      ...(meta ? { meta } : {}),
    });
    fs.appendFileSync(logPath, entry + '\n', 'utf8');
  }

  public readLogLines(logName: string, limit = 150): string[] {
    const safeName = logName.replace(/[^a-zA-Z0-9_-]/g, '_');
    const logPath = this.safeResolve('logs', `${safeName}.log`);
    if (!fs.existsSync(logPath)) return [];
    const lines = fs.readFileSync(logPath, 'utf8').trim().split('\n').filter(Boolean);
    return lines.slice(-limit);
  }

  public listLogFiles(): Array<{ name: string; sizeBytes: number; updatedAt: string }> {
    const logsDir = this.safeResolve('logs');
    if (!fs.existsSync(logsDir)) return [];
    return fs
      .readdirSync(logsDir)
      .filter((f) => f.endsWith('.log'))
      .map((f) => {
        const stat = fs.statSync(path.join(logsDir, f));
        return {
          name: f.replace(/\.log$/, ''),
          sizeBytes: stat.size,
          updatedAt: stat.mtime.toISOString(),
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getDirectorySize(dirPath: string): number {
    if (!fs.existsSync(dirPath)) return 0;
    const stat = fs.lstatSync(dirPath);
    if (!stat.isDirectory()) return stat.size;
    let total = 0;
    for (const entry of fs.readdirSync(dirPath)) {
      total += this.getDirectorySize(path.join(dirPath, entry));
    }
    return total;
  }

  public getStorageBreakdown(): {
    filesystem: { totalBytes: number; freeBytes: number; usedBytes: number } | null;
    categories: Record<AppDataDirName, number>;
    totalAppBytes: number;
  } {
    let filesystem: { totalBytes: number; freeBytes: number; usedBytes: number } | null = null;
    try {
      const s = fs.statfsSync(this.rootDir);
      const totalBytes = Number(s.blocks) * Number(s.bsize);
      const freeBytes = Number(s.bavail) * Number(s.bsize);
      filesystem = {
        totalBytes,
        freeBytes,
        usedBytes: Math.max(0, totalBytes - freeBytes),
      };
    } catch {
      filesystem = null;
    }

    const categories = {} as Record<AppDataDirName, number>;
    let totalAppBytes = 0;
    for (const dir of APP_DATA_DIRS) {
      const bytes = this.getDirectorySize(path.join(this.rootDir, dir));
      categories[dir] = bytes;
      totalAppBytes += bytes;
    }

    return { filesystem, categories, totalAppBytes };
  }

  public clearCache(): { removedFiles: number; freedBytes: number } {
    const cacheDir = this.safeResolve('cache');
    let removedFiles = 0;
    let freedBytes = 0;

    const walk = (target: string) => {
      if (!fs.existsSync(target)) return;
      for (const entry of fs.readdirSync(target)) {
        const full = path.join(target, entry);
        const stat = fs.lstatSync(full);
        if (stat.isDirectory()) {
          walk(full);
          fs.rmdirSync(full);
        } else {
          freedBytes += stat.size;
          fs.unlinkSync(full);
          removedFiles += 1;
        }
      }
    };

    walk(cacheDir);
    this.appendLog('storage', 'INFO', 'Cleared safe cache directory', { removedFiles, freedBytes });
    return { removedFiles, freedBytes };
  }
}
