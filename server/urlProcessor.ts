import crypto from 'node:crypto';
import path from 'node:path';
import type { PanelDatabase } from './db.ts';
import type { StorageManager } from './storage.ts';
import { validateSafeExternalUrl } from './security.ts';

export type VideoPlatform = 'youtube' | 'facebook' | 'instagram' | 'tiktok' | 'telegram' | 'direct_video' | 'website_other';

export function detectUrlsInText(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s<>()]+/gi) || [];
  return [...new Set(matches.map((m) => m.replace(/[),.!?;:]+$/, '')))];
}

export function classifyPlatform(urlObj: URL): VideoPlatform {
  const host = urlObj.hostname.toLowerCase();
  const pathname = urlObj.pathname.toLowerCase();
  if (host.includes('youtube.com') || host === 'youtu.be') return 'youtube';
  if (host.includes('facebook.com') || host === 'fb.watch' || host.includes('fb.com')) return 'facebook';
  if (host.includes('instagram.com') || host === 'instagr.am') return 'instagram';
  if (host.includes('tiktok.com')) return 'tiktok';
  if (host === 't.me' || host.includes('telegram.me') || host.includes('telegram.org')) return 'telegram';
  if (/\.(mp4|mkv|webm|mov|m3u8)$/i.test(pathname)) return 'direct_video';
  return 'website_other';
}

export function canonicalizeUrl(urlObj: URL): string {
  const cleaned = new URL(urlObj.toString());
  for (const param of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'igshid', 'si']) {
    cleaned.searchParams.delete(param);
  }
  cleaned.hash = '';
  return cleaned.toString();
}

export class UrlProcessorService {
  private readonly db: PanelDatabase;
  private readonly storage: StorageManager;

  constructor(db: PanelDatabase, storage: StorageManager) {
    this.db = db;
    this.storage = storage;
  }

  public async ingestUrlSubmission(input: {
    partnerId: string | null;
    telegramMessageId?: number | null;
    rawUrl: string;
    fallbackCaption?: string;
    strictSsrf?: boolean;
  }) {
    const validated = await validateSafeExternalUrl(input.rawUrl, input.strictSsrf !== false);
    const canonical = canonicalizeUrl(validated);
    const urlHash = crypto.createHash('sha256').update(canonical).digest('hex');
    const platform = classifyPlatform(validated);

    const existing = this.db.db
      .prepare("SELECT id, status FROM url_submissions WHERE url_sha256 = ? AND status != 'FAILED' LIMIT 1")
      .get(urlHash) as { id: string; status: string } | undefined;

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    if (existing) {
      this.db.db
        .prepare(
          `INSERT INTO url_submissions (id, partner_id, telegram_message_id, raw_url, canonical_url, url_sha256, platform, fallback_caption, status, error_code, error_message, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DUPLICATE_SKIPPED', 'ERR_DUPLICATE_URL', 'Canonical URL already processed', ?)`
        )
        .run(id, input.partnerId, input.telegramMessageId ?? null, input.rawUrl, canonical, urlHash, platform, input.fallbackCaption || '', now);

      this.db.recordAudit('urls', 'duplicate_skip', canonical, 'blocked', { existingId: existing.id }, 'WARN');
      return { id, duplicate: true, canonicalUrl: canonical, platform, status: 'DUPLICATE_SKIPPED' };
    }

    // Extract metadata with safe timeout + caption fallback
    const meta = await this.extractMetadata(canonical, platform, input.fallbackCaption || '');

    this.db.db
      .prepare(
        `INSERT INTO url_submissions (id, partner_id, telegram_message_id, raw_url, canonical_url, url_sha256, platform, extracted_title, extracted_desc, fallback_caption, thumbnail_rel_path, metadata_source, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VALIDATED', ?)`
      )
      .run(
        id,
        input.partnerId,
        input.telegramMessageId ?? null,
        input.rawUrl,
        canonical,
        urlHash,
        platform,
        meta.title,
        meta.description,
        input.fallbackCaption || '',
        meta.thumbnailRelPath,
        meta.source,
        now
      );

    if (input.partnerId) {
      this.db.db.prepare('UPDATE partners SET submission_count = submission_count + 1, updated_at = ? WHERE id = ?').run(now, input.partnerId);
    }

    this.db.recordAudit('urls', 'ingest', canonical, 'success', { platform, metadataSource: meta.source });
    return {
      id,
      duplicate: false,
      canonicalUrl: canonical,
      platform,
      title: meta.title,
      description: meta.description,
      thumbnailRelPath: meta.thumbnailRelPath,
      metadataSource: meta.source,
      status: 'VALIDATED',
    };
  }

  private async extractMetadata(
    url: string,
    platform: VideoPlatform,
    fallbackCaption: string
  ): Promise<{ title: string; description: string; thumbnailRelPath: string; source: 'extracted' | 'partner_fallback' }> {
    let title = '';
    let description = '';
    let thumbnailRelPath = '';

    try {
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'MY-PANEL-MetadataBot/2.0' },
        redirect: 'manual',
        signal: AbortSignal.timeout(4500),
      });
      if (resp.ok && (resp.headers.get('content-type') || '').includes('text/html')) {
        const reader = resp.body?.getReader();
        let html = '';
        if (reader) {
          let bytes = 0;
          while (bytes < 256_000) {
            const { done, value } = await reader.read();
            if (done || !value) break;
            bytes += value.length;
            html += Buffer.from(value).toString('utf8');
          }
          await reader.cancel().catch(() => {});
        }
        title = this.matchMeta(html, 'og:title') || this.matchTitleTag(html);
        description = this.matchMeta(html, 'og:description') || this.matchMeta(html, 'description');
        const thumbUrl = this.matchMeta(html, 'og:image');
        if (thumbUrl) {
          thumbnailRelPath = await this.downloadThumbnailSafe(thumbUrl);
        }
      }
    } catch {
      // Fall back cleanly to partner caption
    }

    if (!title.trim()) {
      const captionLines = fallbackCaption
        .split('\n')
        .map((l) => l.replace(/https?:\/\/\S+/gi, '').trim())
        .filter(Boolean);
      return {
        title: captionLines[0] || `New Video (${platform.toUpperCase()})`,
        description: captionLines.slice(1).join('\n') || description || '',
        thumbnailRelPath,
        source: 'partner_fallback',
      };
    }

    return {
      title: title.slice(0, 180),
      description: (description || fallbackCaption.replace(/https?:\/\/\S+/gi, '').trim()).slice(0, 600),
      thumbnailRelPath,
      source: 'extracted',
    };
  }

  private matchMeta(html: string, property: string): string {
    const re = new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']+)["']`, 'i');
    const m = html.match(re);
    return m ? m[1].trim() : '';
  }

  private matchTitleTag(html: string): string {
    const m = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    return m ? m[1].trim() : '';
  }

  private async downloadThumbnailSafe(thumbUrl: string): Promise<string> {
    try {
      const safe = await validateSafeExternalUrl(thumbUrl, true);
      const resp = await fetch(safe.toString(), { signal: AbortSignal.timeout(4000) });
      if (!resp.ok) return '';
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.length === 0 || buf.length > 5 * 1024 * 1024) return '';
      // Validate JPEG or PNG magic bytes
      const isJpg = buf[0] === 0xff && buf[1] === 0xd8;
      const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      if (!isJpg && !isPng) return '';
      const rel = `${crypto.randomUUID()}.${isPng ? 'png' : 'jpg'}`;
      this.storage.atomicWriteFile(this.storage.safeResolve('thumbnails', rel), buf);
      return rel;
    } catch {
      return '';
    }
  }

  public listSubmissions() {
    const rows = this.db.db
      .prepare(
        `SELECT u.*, p.display_name as partner_name
         FROM url_submissions u
         LEFT JOIN partners p ON p.id = u.partner_id
         ORDER BY u.created_at DESC LIMIT 200`
      )
      .all() as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: String(r.id),
      partnerId: r.partner_id ? String(r.partner_id) : null,
      partnerName: r.partner_name ? String(r.partner_name) : 'Admin Manual',
      rawUrl: String(r.raw_url),
      canonicalUrl: String(r.canonical_url),
      platform: String(r.platform),
      title: String(r.extracted_title || ''),
      description: String(r.extracted_desc || ''),
      metadataSource: String(r.metadata_source || 'partner_fallback'),
      status: String(r.status),
      errorCode: String(r.error_code || ''),
      errorMessage: String(r.error_message || ''),
      createdAt: String(r.created_at),
    }));
  }
}
