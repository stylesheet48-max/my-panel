import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { StorageManager, AppDataDirName } from './storage.ts';
import type { PanelDatabase } from './db.ts';

export type BackupScope = 'databases' | 'configuration' | 'metadata';

interface BackupFileEntry {
  scope: BackupScope;
  relPath: string;
  sizeBytes: number;
  sha256: string;
  contentBase64: string;
}

interface BackupArchive {
  schemaVersion: number;
  appName: string;
  createdAt: string;
  scopes: BackupScope[];
  files: BackupFileEntry[];
}

export class BackupService {
  private readonly storage: StorageManager;
  private readonly db: PanelDatabase;

  constructor(storage: StorageManager, db: PanelDatabase) {
    this.storage = storage;
    this.db = db;
  }

  public listBackups() {
    const rows = this.db.db.prepare('SELECT * FROM backups ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
    return rows.map((r) => {
      const filePath = this.storage.safeResolve('backups', String(r.filename));
      return {
        id: String(r.id),
        filename: String(r.filename),
        scopes: JSON.parse(String(r.scopes_json)) as BackupScope[],
        checksumSha256: String(r.checksum_sha256),
        sizeBytes: Number(r.size_bytes),
        verified: Number(r.verified) === 1 && fs.existsSync(filePath),
        createdAt: String(r.created_at),
      };
    });
  }

  public createBackup(scopes: BackupScope[]) {
    const validScopes: BackupScope[] = scopes.filter((s) => ['databases', 'configuration', 'metadata'].includes(s));
    if (validScopes.length === 0) throw new Error('ERR_VALIDATION: Select at least one backup scope');

    const files: BackupFileEntry[] = [];
    for (const scope of validScopes) {
      const dir = this.storage.safeResolve(scope as AppDataDirName);
      this.collectFiles(scope, dir, dir, files);
    }

    const now = new Date().toISOString();
    const archive: BackupArchive = { schemaVersion: 2, appName: 'MY PANEL', createdAt: now, scopes: validScopes, files };
    const jsonStr = JSON.stringify(archive, null, 2);
    const checksum = crypto.createHash('sha256').update(jsonStr).digest('hex');
    const id = crypto.randomUUID();
    const filename = `mypanel-backup-${now.replace(/[:.]/g, '-')}.mpb.json`;
    const targetPath = this.storage.safeResolve('backups', filename);
    this.storage.atomicWriteFile(targetPath, jsonStr);

    this.db.db
      .prepare('INSERT INTO backups (id, filename, scopes_json, checksum_sha256, size_bytes, verified, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)')
      .run(id, filename, JSON.stringify(validScopes), checksum, fs.statSync(targetPath).size, now);
    this.db.recordAudit('backup', 'create', filename, 'success', { scopes: validScopes });
    return this.listBackups().find((b) => b.id === id)!;
  }

  public verifyBackup(id: string): { valid: boolean; reason: string; scopes: BackupScope[]; fileCount: number } {
    const row = this.db.db.prepare('SELECT * FROM backups WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!row) throw new Error('ERR_NOT_FOUND: Backup record not found');

    const filePath = this.storage.safeResolve('backups', String(row.filename));
    if (!fs.existsSync(filePath)) return { valid: false, reason: 'Backup file missing', scopes: [], fileCount: 0 };

    const raw = fs.readFileSync(filePath, 'utf8');
    if (crypto.createHash('sha256').update(raw).digest('hex') !== String(row.checksum_sha256)) {
      return { valid: false, reason: 'Archive SHA-256 mismatch', scopes: [], fileCount: 0 };
    }
    const parsed = JSON.parse(raw) as BackupArchive;
    for (const f of parsed.files) {
      const hash = crypto.createHash('sha256').update(Buffer.from(f.contentBase64, 'base64')).digest('hex');
      if (hash !== f.sha256) return { valid: false, reason: `File checksum mismatch: ${f.relPath}`, scopes: parsed.scopes, fileCount: parsed.files.length };
    }
    return { valid: true, reason: 'All SHA-256 checksums verified', scopes: parsed.scopes, fileCount: parsed.files.length };
  }

  public restoreBackup(id: string, confirmed: boolean) {
    if (!confirmed) throw new Error('ERR_VALIDATION: Backup restore requires explicit confirmation');
    const v = this.verifyBackup(id);
    if (!v.valid) throw new Error(`Restore blocked: ${v.reason}`);

    const row = this.db.db.prepare('SELECT * FROM backups WHERE id = ?').get(id) as Record<string, unknown>;
    const archive = JSON.parse(fs.readFileSync(this.storage.safeResolve('backups', String(row.filename)), 'utf8')) as BackupArchive;
    let restoredFiles = 0;
    for (const file of archive.files) {
      if (file.relPath === 'panel_platform.db' || file.relPath === '.master.key') continue;
      const dest = this.storage.safeResolve(file.scope, ...file.relPath.split('/'));
      this.storage.atomicWriteFile(dest, Buffer.from(file.contentBase64, 'base64'));
      restoredFiles += 1;
    }
    this.db.recordAudit('backup', 'restore', String(row.filename), 'success', { restoredFiles });
    return { restoredFiles, scopes: archive.scopes };
  }

  private collectFiles(scope: BackupScope, root: string, current: string, out: BackupFileEntry[]): void {
    if (!fs.existsSync(current)) return;
    for (const entry of fs.readdirSync(current)) {
      const full = path.join(current, entry);
      const st = fs.lstatSync(full);
      if (st.isDirectory()) this.collectFiles(scope, root, full, out);
      else {
        const relPath = path.relative(root, full).split(path.sep).join('/');
        if (relPath.endsWith('-wal') || relPath.endsWith('-shm') || relPath === '.master.key') continue;
        const buf = fs.readFileSync(full);
        out.push({
          scope,
          relPath,
          sizeBytes: buf.length,
          sha256: crypto.createHash('sha256').update(buf).digest('hex'),
          contentBase64: buf.toString('base64'),
        });
      }
    }
  }
}
