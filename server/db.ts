import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import type { StorageManager } from './storage.ts';
import { hashPassword, redactSensitiveText } from './security.ts';

export type JobState = 'PENDING' | 'RUNNING' | 'RETRYING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export class PanelDatabase {
  public readonly db: DatabaseSync;
  public readonly dbPath: string;

  constructor(storage: StorageManager) {
    this.dbPath = storage.safeResolve('databases', 'panel_platform.db');
    this.db = new DatabaseSync(this.dbPath);
    this.initSchema();
    this.seedDefaults();
  }

  private initSchema(): void {
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS admin_users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS admin_sessions (
        id TEXT PRIMARY KEY,
        token_hash TEXT NOT NULL UNIQUE,
        username TEXT NOT NULL,
        ip_addr TEXT NOT NULL DEFAULT '',
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_token ON admin_sessions(token_hash);
      CREATE INDEX IF NOT EXISTS idx_sessions_exp ON admin_sessions(expires_at);

      CREATE TABLE IF NOT EXISTS videos (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        file_rel_path TEXT NOT NULL UNIQUE,
        thumbnail_rel_path TEXT NOT NULL DEFAULT '',
        mime_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        duration_sec INTEGER,
        sha256 TEXT NOT NULL,
        source_type TEXT NOT NULL DEFAULT 'upload',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_videos_sha256 ON videos(sha256);
      CREATE INDEX IF NOT EXISTS idx_videos_created ON videos(created_at);

      CREATE TABLE IF NOT EXISTS youtube_uploads (
        id TEXT PRIMARY KEY,
        video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
        youtube_video_id TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        tags_json TEXT NOT NULL DEFAULT '[]',
        privacy_status TEXT NOT NULL DEFAULT 'private' CHECK (privacy_status = 'private'),
        privacy_verified INTEGER NOT NULL DEFAULT 0,
        upload_status TEXT NOT NULL DEFAULT 'PENDING',
        processing_status TEXT NOT NULL DEFAULT 'pending',
        bytes_uploaded INTEGER NOT NULL DEFAULT 0,
        total_bytes INTEGER NOT NULL DEFAULT 0,
        resumable_session_uri TEXT NOT NULL DEFAULT '',
        error_message TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_yt_video ON youtube_uploads(video_id);
      CREATE INDEX IF NOT EXISTS idx_yt_status ON youtube_uploads(upload_status);

      CREATE TABLE IF NOT EXISTS partners (
        id TEXT PRIMARY KEY,
        telegram_user_id INTEGER NOT NULL UNIQUE,
        telegram_username TEXT NOT NULL DEFAULT '',
        display_name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
        submission_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_partners_tg_id ON partners(telegram_user_id);
      CREATE INDEX IF NOT EXISTS idx_partners_status ON partners(status);

      CREATE TABLE IF NOT EXISTS url_submissions (
        id TEXT PRIMARY KEY,
        partner_id TEXT REFERENCES partners(id) ON DELETE SET NULL,
        telegram_message_id INTEGER,
        raw_url TEXT NOT NULL,
        canonical_url TEXT NOT NULL,
        url_sha256 TEXT NOT NULL,
        platform TEXT NOT NULL,
        extracted_title TEXT NOT NULL DEFAULT '',
        extracted_desc TEXT NOT NULL DEFAULT '',
        fallback_caption TEXT NOT NULL DEFAULT '',
        thumbnail_rel_path TEXT NOT NULL DEFAULT '',
        metadata_source TEXT NOT NULL DEFAULT 'partner_fallback',
        status TEXT NOT NULL DEFAULT 'RECEIVED',
        error_code TEXT NOT NULL DEFAULT '',
        error_message TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_url_sha256 ON url_submissions(url_sha256);
      CREATE INDEX IF NOT EXISTS idx_url_partner ON url_submissions(partner_id);
      CREATE INDEX IF NOT EXISTS idx_url_status ON url_submissions(status);

      CREATE TABLE IF NOT EXISTS api_providers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        provider_type TEXT NOT NULL DEFAULT 'shrtfly_candidate',
        base_url TEXT NOT NULL,
        auth_mode TEXT NOT NULL DEFAULT 'query_api',
        encrypted_credentials TEXT NOT NULL DEFAULT '',
        config_json TEXT NOT NULL DEFAULT '{}',
        is_active INTEGER NOT NULL DEFAULT 0,
        dry_run_mode INTEGER NOT NULL DEFAULT 1,
        rate_limit_rpm INTEGER NOT NULL DEFAULT 30,
        last_verified_at TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_provider_active ON api_providers(is_active);

      CREATE TABLE IF NOT EXISTS monetized_links (
        id TEXT PRIMARY KEY,
        provider_id TEXT NOT NULL REFERENCES api_providers(id) ON DELETE CASCADE,
        submission_id TEXT REFERENCES url_submissions(id) ON DELETE SET NULL,
        target_url TEXT NOT NULL,
        short_url TEXT NOT NULL UNIQUE,
        provider_link_id TEXT NOT NULL DEFAULT '',
        is_dry_run INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISABLED', 'ERROR')),
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_mlinks_short ON monetized_links(short_url);
      CREATE INDEX IF NOT EXISTS idx_mlinks_sub ON monetized_links(submission_id);

      CREATE TABLE IF NOT EXISTS telegram_posts (
        id TEXT PRIMARY KEY,
        submission_id TEXT REFERENCES url_submissions(id) ON DELETE SET NULL,
        monetized_link_id TEXT REFERENCES monetized_links(id) ON DELETE SET NULL,
        video_id TEXT REFERENCES videos(id) ON DELETE SET NULL,
        channel_id TEXT NOT NULL,
        telegram_message_id INTEGER,
        telegram_file_id TEXT NOT NULL DEFAULT '',
        distribution_mode TEXT NOT NULL DEFAULT 'hybrid',
        caption_preview TEXT NOT NULL DEFAULT '',
        publish_status TEXT NOT NULL DEFAULT 'QUEUED',
        error_message TEXT NOT NULL DEFAULT '',
        published_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_tg_posts_status ON telegram_posts(publish_status);
      CREATE INDEX IF NOT EXISTS idx_tg_posts_pub ON telegram_posts(published_at);

      CREATE TABLE IF NOT EXISTS link_stats_snapshots (
        id TEXT PRIMARY KEY,
        monetized_link_id TEXT NOT NULL REFERENCES monetized_links(id) ON DELETE CASCADE,
        raw_clicks INTEGER,
        valid_monetized_views INTEGER,
        reported_revenue_usd REAL,
        data_availability TEXT NOT NULL DEFAULT 'unavailable',
        captured_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_stats_link_time ON link_stats_snapshots(monetized_link_id, captured_at);

      CREATE TABLE IF NOT EXISTS withdrawals (
        id TEXT PRIMARY KEY,
        provider_id TEXT REFERENCES api_providers(id) ON DELETE SET NULL,
        amount REAL NOT NULL,
        currency TEXT NOT NULL DEFAULT 'USD',
        payout_method TEXT NOT NULL DEFAULT 'UPI',
        upi_id_masked TEXT NOT NULL DEFAULT '',
        external_ref TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSING', 'PAID', 'REJECTED')),
        requested_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_withdrawals_status ON withdrawals(status);

      CREATE TABLE IF NOT EXISTS background_jobs (
        id TEXT PRIMARY KEY,
        job_type TEXT NOT NULL,
        idempotency_key TEXT NOT NULL UNIQUE,
        payload_json TEXT NOT NULL DEFAULT '{}',
        state TEXT NOT NULL DEFAULT 'PENDING' CHECK (state IN ('PENDING', 'RUNNING', 'RETRYING', 'COMPLETED', 'FAILED', 'CANCELLED')),
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 4,
        next_run_at TEXT NOT NULL,
        progress_percent INTEGER NOT NULL DEFAULT 0,
        error_message TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_jobs_state_next ON background_jobs(state, next_run_at);

      CREATE TABLE IF NOT EXISTS activity_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category TEXT NOT NULL,
        severity TEXT NOT NULL DEFAULT 'INFO',
        actor_type TEXT NOT NULL DEFAULT 'system',
        actor_id TEXT NOT NULL DEFAULT '',
        action TEXT NOT NULL,
        target TEXT NOT NULL DEFAULT '',
        outcome TEXT NOT NULL,
        details_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_logs_cat_time ON activity_logs(category, created_at);
      CREATE INDEX IF NOT EXISTS idx_logs_sev ON activity_logs(severity);

      CREATE TABLE IF NOT EXISTS system_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        is_sensitive INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS backups (
        id TEXT PRIMARY KEY,
        filename TEXT NOT NULL UNIQUE,
        scopes_json TEXT NOT NULL,
        checksum_sha256 TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        verified INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );
    `);
  }

  private seedDefaults(): void {
    const now = new Date().toISOString();

    // Seed default ShrtFly Candidate provider in Dry-Run mode if no providers exist
    const provCount = this.db.prepare('SELECT COUNT(*) as cnt FROM api_providers').get() as { cnt: number };
    if (provCount.cnt === 0) {
      this.db
        .prepare(
          `INSERT INTO api_providers (id, name, provider_type, base_url, auth_mode, encrypted_credentials, config_json, is_active, dry_run_mode, rate_limit_rpm, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 30, ?)`
        )
        .run(
          'shrtfly-default',
          'ShrtFly (Candidate Adapter)',
          'shrtfly_candidate',
          'https://shrtfly.com/api',
          'query_api',
          '',
          JSON.stringify({
            method: 'GET',
            urlParam: 'url',
            apiParam: 'api',
            extraParams: { type: '1', format: 'json' },
            responseUrlPath: 'shortenedUrl',
            supportsStatsApi: false,
            supportsBalanceApi: false,
            supportsWithdrawalApi: false,
            note: 'Verified shortening endpoint (GET /api). Stats/balance/UPI payouts handled on ShrtFly Publisher Dashboard.',
          }),
          now
        );
    }

    // Seed Admin user from env if provided and no admin user exists
    const adminCount = this.db.prepare('SELECT COUNT(*) as cnt FROM admin_users').get() as { cnt: number };
    const envUser = (process.env.ADMIN_USERNAME || '').trim();
    const envPass = (process.env.ADMIN_PASSWORD || '').trim();
    if (adminCount.cnt === 0 && envUser && envPass) {
      this.db
        .prepare('INSERT INTO admin_users (id, username, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
        .run(crypto.randomUUID(), envUser, hashPassword(envPass), now, now);
    }
  }

  public recordAudit(
    category: string,
    action: string,
    target: string,
    outcome: 'success' | 'failure' | 'blocked',
    details: Record<string, unknown> = {},
    severity: 'INFO' | 'WARN' | 'ERROR' | 'SECURITY' = outcome === 'blocked' ? 'SECURITY' : outcome === 'failure' ? 'ERROR' : 'INFO',
    actorType = 'admin',
    actorId = ''
  ): void {
    const safeDetails = redactSensitiveText(JSON.stringify(details));
    this.db
      .prepare(
        `INSERT INTO activity_logs (category, severity, actor_type, actor_id, action, target, outcome, details_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(category, severity, actorType, actorId, action, redactSensitiveText(target), outcome, safeDetails, new Date().toISOString());
  }

  public enqueueJob(
    jobType: string,
    idempotencyKey: string,
    payload: Record<string, unknown>,
    maxAttempts = 4
  ): { id: string; created: boolean } {
    const existing = this.db.prepare('SELECT id FROM background_jobs WHERE idempotency_key = ?').get(idempotencyKey) as
      | { id: string }
      | undefined;
    if (existing) return { id: existing.id, created: false };

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO background_jobs (id, job_type, idempotency_key, payload_json, state, attempts, max_attempts, next_run_at, progress_percent, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'PENDING', 0, ?, ?, 0, ?, ?)`
      )
      .run(id, jobType, idempotencyKey, JSON.stringify(payload), maxAttempts, now, now, now);
    return { id, created: true };
  }

  public recoverStaleJobs(staleBeforeMs = 120_000): number {
    const cutoff = new Date(Date.now() - staleBeforeMs).toISOString();
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `UPDATE background_jobs SET state = 'RETRYING', next_run_at = ?, updated_at = ?, error_message = 'Recovered stale RUNNING lock after worker restart'
         WHERE state = 'RUNNING' AND updated_at < ?`
      )
      .run(now, now, cutoff);
    return Number(res.changes || 0);
  }

  public close(): void {
    this.db.close();
  }
}
