import fs from 'node:fs';
import crypto from 'node:crypto';
import type { PanelDatabase } from './db.ts';
import type { StorageManager } from './storage.ts';
import type { ConfigManager } from './config.ts';

/**
 * FR-002 & Chapter 16: YouTube OAuth 2.0 + Resumable Upload strictly locked to privacyStatus: "private".
 */
export class YouTubeService {
  private readonly db: PanelDatabase;
  private readonly storage: StorageManager;
  private readonly config: ConfigManager;

  constructor(db: PanelDatabase, storage: StorageManager, config: ConfigManager) {
    this.db = db;
    this.storage = storage;
    this.config = config;
  }

  public getAuthStatus() {
    const yt = this.config.getRawState().applied.youtube;
    return {
      hasClientId: Boolean(yt.clientId),
      hasClientSecret: Boolean(yt.clientSecretEnc),
      connected: Boolean(yt.refreshTokenEnc),
      redirectUri: yt.redirectUri,
      chunkSizeMb: yt.chunkSizeMb,
      enforcedPrivacy: 'private' as const,
    };
  }

  public buildOAuthUrl(): string {
    const yt = this.config.getRawState().applied.youtube;
    if (!yt.clientId) throw new Error('ERR_VALIDATION: Google OAuth Client ID is not configured');
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', yt.clientId);
    url.searchParams.set('redirect_uri', yt.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('prompt', 'consent');
    url.searchParams.set('scope', 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly');
    return url.toString();
  }

  public async exchangeOAuthCode(code: string): Promise<void> {
    const yt = this.config.getRawState().applied.youtube;
    const clientSecret = this.config.vault.decrypt(yt.clientSecretEnc);
    if (!yt.clientId || !clientSecret) {
      throw new Error('ERR_VALIDATION: Google OAuth Client ID and Client Secret must be configured');
    }

    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: code.trim(),
        client_id: yt.clientId,
        client_secret: clientSecret,
        redirect_uri: yt.redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const data = (await resp.json()) as Record<string, any>;
    if (!resp.ok || !data.access_token) {
      throw new Error(`ERR_YT_AUTH_EXPIRED: OAuth code exchange failed (${data.error_description || data.error || resp.status})`);
    }

    const expiresAt = new Date(Date.now() + Number(data.expires_in || 3600) * 1000).toISOString();
    this.config.savePatch(
      {
        youtube: {
          accessTokenEnc: this.config.vault.encrypt(String(data.access_token)),
          ...(data.refresh_token ? { refreshTokenEnc: this.config.vault.encrypt(String(data.refresh_token)) } : {}),
          tokenExpiresAt: expiresAt,
        },
      },
      true
    );
    this.db.recordAudit('youtube', 'oauth_connect', 'youtube_api_v3', 'success');
  }

  public async getValidAccessToken(): Promise<string> {
    const yt = this.config.getRawState().applied.youtube;
    if (!yt.refreshTokenEnc) throw new Error('ERR_YT_AUTH_EXPIRED: YouTube OAuth account not connected');

    if (yt.accessTokenEnc && yt.tokenExpiresAt && Date.parse(yt.tokenExpiresAt) > Date.now() + 60_000) {
      return this.config.vault.decrypt(yt.accessTokenEnc);
    }

    const clientSecret = this.config.vault.decrypt(yt.clientSecretEnc);
    const refreshToken = this.config.vault.decrypt(yt.refreshTokenEnc);
    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: yt.clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    });
    const data = (await resp.json()) as Record<string, any>;
    if (!resp.ok || !data.access_token) {
      throw new Error(`ERR_YT_AUTH_EXPIRED: Refresh failed (${data.error_description || resp.status})`);
    }
    const expiresAt = new Date(Date.now() + Number(data.expires_in || 3600) * 1000).toISOString();
    this.config.savePatch(
      {
        youtube: {
          accessTokenEnc: this.config.vault.encrypt(String(data.access_token)),
          tokenExpiresAt: expiresAt,
        },
      },
      true
    );
    return String(data.access_token);
  }

  /**
   * Queues a YouTube upload strictly locked to privacyStatus: 'private'.
   * Rejects any attempt to specify public/unlisted.
   */
  public queuePrivateUpload(input: { videoId: string; title?: string; description?: string; tags?: string[]; requestedPrivacy?: string }) {
    if (input.requestedPrivacy && input.requestedPrivacy !== 'private') {
      this.db.recordAudit('youtube', 'reject_non_private', input.videoId, 'blocked', { requestedPrivacy: input.requestedPrivacy }, 'SECURITY');
      throw new Error('ERR_VALIDATION: YouTube uploads are strictly locked to privacyStatus: "private"');
    }

    const video = this.db.db.prepare('SELECT * FROM videos WHERE id = ?').get(input.videoId) as Record<string, unknown> | undefined;
    if (!video) throw new Error('ERR_NOT_FOUND: Video not found');

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const title = (input.title || String(video.title)).trim().slice(0, 100);
    const desc = (input.description ?? String(video.description || '')).trim().slice(0, 5000);
    const tagsJson = JSON.stringify(Array.isArray(input.tags) ? input.tags.slice(0, 20) : []);

    this.db.db
      .prepare(
        `INSERT INTO youtube_uploads (id, video_id, title, description, tags_json, privacy_status, privacy_verified, upload_status, total_bytes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'private', 0, 'PENDING', ?, ?, ?)`
      )
      .run(id, input.videoId, title, desc, tagsJson, Number(video.size_bytes), now, now);

    this.db.enqueueJob('YOUTUBE_RESUMABLE_UPLOAD', `yt:${id}`, { uploadRecordId: id });
    this.db.recordAudit('youtube', 'queue_private_upload', title, 'success', { uploadId: id, privacyStatus: 'private' });
    return this.listUploads().find((u) => u.id === id)!;
  }

  /**
   * Executes resumable chunked upload + mandatory post-upload privacyStatus === 'private' verification.
   */
  public async executeResumableUpload(uploadRecordId: string): Promise<void> {
    const rec = this.db.db.prepare('SELECT * FROM youtube_uploads WHERE id = ?').get(uploadRecordId) as Record<string, unknown> | undefined;
    if (!rec) throw new Error('Upload record not found');

    const video = this.db.db.prepare('SELECT * FROM videos WHERE id = ?').get(String(rec.video_id)) as Record<string, unknown> | undefined;
    if (!video) throw new Error('Source video file record missing');

    const filePath = this.storage.safeResolve('videos', String(video.file_rel_path));
    if (!fs.existsSync(filePath)) throw new Error('Video file missing on disk');

    const totalBytes = fs.statSync(filePath).size;
    const accessToken = await this.getValidAccessToken();

    let sessionUri = String(rec.resumable_session_uri || '');
    if (!sessionUri) {
      const initResp = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': String(totalBytes),
          'X-Upload-Content-Type': String(video.mime_type || 'video/mp4'),
        },
        body: JSON.stringify({
          snippet: {
            title: String(rec.title),
            description: String(rec.description),
            tags: JSON.parse(String(rec.tags_json || '[]')),
            categoryId: '22',
          },
          status: { privacyStatus: 'private' },
        }),
      });

      if (!initResp.ok) {
        const errBody = await initResp.text();
        throw new Error(`ERR_YT_UPLOAD_INIT: ${initResp.status} ${errBody.slice(0, 200)}`);
      }
      sessionUri = initResp.headers.get('location') || '';
      if (!sessionUri) throw new Error('YouTube did not return resumable Location header');
      this.db.db
        .prepare("UPDATE youtube_uploads SET resumable_session_uri = ?, upload_status = 'UPLOADING', updated_at = ? WHERE id = ?")
        .run(sessionUri, new Date().toISOString(), uploadRecordId);
    }

    const chunkSize = Math.max(1, this.config.getRawState().applied.youtube.chunkSizeMb) * 1024 * 1024;
    let offset = Number(rec.bytes_uploaded || 0);
    const fd = fs.openSync(filePath, 'r');

    try {
      let youtubeVideoId = '';
      while (offset < totalBytes) {
        const len = Math.min(chunkSize, totalBytes - offset);
        const buf = Buffer.alloc(len);
        fs.readSync(fd, buf, 0, len, offset);

        const putResp = await fetch(sessionUri, {
          method: 'PUT',
          headers: {
            'Content-Length': String(len),
            'Content-Range': `bytes ${offset}-${offset + len - 1}/${totalBytes}`,
          },
          body: buf,
        });

        if (putResp.status === 308) {
          offset += len;
          this.db.db
            .prepare('UPDATE youtube_uploads SET bytes_uploaded = ?, updated_at = ? WHERE id = ?')
            .run(offset, new Date().toISOString(), uploadRecordId);
          continue;
        }
        if (putResp.ok) {
          const doneJson = (await putResp.json()) as { id?: string };
          youtubeVideoId = String(doneJson.id || '');
          offset = totalBytes;
          break;
        }
        throw new Error(`YouTube chunk upload failed (${putResp.status})`);
      }

      if (!youtubeVideoId) throw new Error('YouTube upload finished without returning video ID');

      // Mandatory Post-Upload Privacy Verification
      const verifyResp = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=status,processingDetails&id=${encodeURIComponent(youtubeVideoId)}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      const verifyData = (await verifyResp.json()) as {
        items?: Array<{ status?: { privacyStatus?: string }; processingDetails?: { processingStatus?: string } }>;
      };
      const item = verifyData.items?.[0];
      const verifiedPrivate = item?.status?.privacyStatus === 'private';

      if (!verifiedPrivate) {
        this.db.recordAudit('youtube', 'privacy_mismatch', youtubeVideoId, 'failure', { observed: item?.status?.privacyStatus }, 'SECURITY');
        throw new Error(`ERR_YT_PRIVACY_MISMATCH: Observed "${item?.status?.privacyStatus}" instead of "private"`);
      }

      this.db.db
        .prepare(
          `UPDATE youtube_uploads SET youtube_video_id = ?, privacy_verified = 1, upload_status = 'COMPLETED',
           processing_status = ?, bytes_uploaded = ?, updated_at = ? WHERE id = ?`
        )
        .run(
          youtubeVideoId,
          String(item?.processingDetails?.processingStatus || 'succeeded'),
          totalBytes,
          new Date().toISOString(),
          uploadRecordId
        );
      this.db.recordAudit('youtube', 'upload_verified_private', youtubeVideoId, 'success');
    } finally {
      fs.closeSync(fd);
    }
  }

  public listUploads() {
    const rows = this.db.db.prepare('SELECT * FROM youtube_uploads ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      videoId: String(r.video_id),
      youtubeVideoId: String(r.youtube_video_id || ''),
      title: String(r.title),
      description: String(r.description || ''),
      privacyStatus: 'private' as const,
      privacyVerified: Number(r.privacy_verified) === 1,
      uploadStatus: String(r.upload_status),
      processingStatus: String(r.processing_status || 'pending'),
      bytesUploaded: Number(r.bytes_uploaded || 0),
      totalBytes: Number(r.total_bytes || 0),
      errorMessage: String(r.error_message || ''),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }
}
