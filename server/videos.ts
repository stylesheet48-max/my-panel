import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import type http from 'node:http';
import type { PanelDatabase } from './db.ts';
import type { StorageManager } from './storage.ts';

export class VideoService {
  private readonly db: PanelDatabase;
  private readonly storage: StorageManager;

  constructor(db: PanelDatabase, storage: StorageManager) {
    this.db = db;
    this.storage = storage;
  }

  public listVideos() {
    const rows = this.db.db.prepare('SELECT * FROM videos ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
    return rows.map((r) => {
      const fullPath = this.storage.safeResolve('videos', String(r.file_rel_path));
      const exists = fs.existsSync(fullPath);
      return {
        id: String(r.id),
        title: String(r.title),
        description: String(r.description || ''),
        fileRelPath: String(r.file_rel_path),
        thumbnailRelPath: String(r.thumbnail_rel_path || ''),
        mimeType: String(r.mime_type),
        sizeBytes: exists ? fs.statSync(fullPath).size : Number(r.size_bytes),
        durationSec: r.duration_sec !== null && r.duration_sec !== undefined ? Number(r.duration_sec) : null,
        sha256: String(r.sha256),
        sourceType: String(r.source_type),
        fileExists: exists,
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      };
    });
  }

  public async saveUploadedVideo(input: {
    filename: string;
    mimeType: string;
    title: string;
    description?: string;
    buffer: Buffer;
  }) {
    const title = (input.title || '').trim();
    if (!title || title.length > 120) {
      throw new Error('ERR_VALIDATION: Video title must be 1–120 characters');
    }
    if (input.buffer.length === 0) {
      throw new Error('ERR_VALIDATION: Uploaded video file is empty');
    }

    const ext = path.extname(input.filename || '.mp4').toLowerCase();
    const safeExt = ['.mp4', '.mkv', '.webm', '.mov'].includes(ext) ? ext : '.mp4';
    const rel = `${crypto.randomUUID()}${safeExt}`;
    const target = this.storage.safeResolve('videos', rel);
    this.storage.atomicWriteFile(target, input.buffer);

    const sha256 = crypto.createHash('sha256').update(input.buffer).digest('hex');
    const durationSec = this.probeDurationOptional(target);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    this.db.db
      .prepare(
        `INSERT INTO videos (id, title, description, file_rel_path, mime_type, size_bytes, duration_sec, sha256, source_type, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'upload', ?, ?)`
      )
      .run(id, title, (input.description || '').trim(), rel, input.mimeType || 'video/mp4', input.buffer.length, durationSec, sha256, now, now);

    this.db.recordAudit('videos', 'upload', title, 'success', { id, sizeBytes: input.buffer.length });
    return this.listVideos().find((v) => v.id === id)!;
  }

  public deleteVideo(id: string, confirmed: boolean) {
    if (!confirmed) throw new Error('ERR_VALIDATION: Deleting a video requires explicit confirmation');
    const rec = this.listVideos().find((v) => v.id === id);
    if (!rec) throw new Error('ERR_NOT_FOUND: Video not found');

    const fullPath = this.storage.safeResolve('videos', rec.fileRelPath);
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
    if (rec.thumbnailRelPath) {
      const thumbPath = this.storage.safeResolve('thumbnails', rec.thumbnailRelPath);
      if (fs.existsSync(thumbPath)) fs.unlinkSync(thumbPath);
    }
    this.db.db.prepare('DELETE FROM videos WHERE id = ?').run(id);
    this.db.recordAudit('videos', 'delete', rec.title, 'success', { id });
    return { deletedId: id };
  }

  public streamVideoRange(id: string, req: http.IncomingMessage, res: http.ServerResponse): boolean {
    const rec = this.listVideos().find((v) => v.id === id);
    if (!rec || !rec.fileExists) return false;
    const filePath = this.storage.safeResolve('videos', rec.fileRelPath);
    const stat = fs.statSync(filePath);
    const total = stat.size;
    const range = req.headers.range;

    if (range) {
      const match = range.match(/bytes=(\d+)-(\d*)/);
      const start = match ? Number(match[1]) : 0;
      const end = match && match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
      if (start >= total || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return true;
      }
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(end - start + 1),
        'Content-Type': rec.mimeType || 'video/mp4',
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return true;
    }

    res.writeHead(200, {
      'Content-Length': String(total),
      'Accept-Ranges': 'bytes',
      'Content-Type': rec.mimeType || 'video/mp4',
    });
    fs.createReadStream(filePath).pipe(res);
    return true;
  }

  private probeDurationOptional(filePath: string): number | null {
    try {
      const out = execFileSync(
        'ffprobe',
        ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
        { encoding: 'utf8', timeout: 3000 }
      ).trim();
      const n = Math.round(Number(out));
      return Number.isFinite(n) && n > 0 ? n : null;
    } catch {
      return null;
    }
  }
}
