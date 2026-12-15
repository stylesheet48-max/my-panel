import crypto from 'node:crypto';
import type { PanelDatabase } from './db.ts';
import type { StorageManager } from './storage.ts';
import { SecretVault, maskSecret, RateLimiter, validateSafeExternalUrl } from './security.ts';

export interface ProviderConfigDto {
  id: string;
  name: string;
  providerType: 'shrtfly_candidate' | 'custom_rest';
  baseUrl: string;
  authMode: 'query_api' | 'bearer_header' | 'x_api_key';
  hasApiKey: boolean;
  maskedApiKey: string;
  config: Record<string, any>;
  isActive: boolean;
  dryRunMode: boolean;
  rateLimitRpm: number;
  lastVerifiedAt: string;
  createdAt: string;
}

export class MonetizationService {
  private readonly db: PanelDatabase;
  private readonly storage: StorageManager;
  private readonly vault: SecretVault;
  private readonly rateLimiter = new RateLimiter();

  constructor(db: PanelDatabase, storage: StorageManager, vault: SecretVault) {
    this.db = db;
    this.storage = storage;
    this.vault = vault;
  }

  public listProviders(): ProviderConfigDto[] {
    const rows = this.db.db.prepare('SELECT * FROM api_providers ORDER BY created_at ASC').all() as Array<Record<string, unknown>>;
    return rows.map((r) => {
      const dec = r.encrypted_credentials ? this.safeDecrypt(String(r.encrypted_credentials)) : '';
      return {
        id: String(r.id),
        name: String(r.name),
        providerType: String(r.provider_type) as ProviderConfigDto['providerType'],
        baseUrl: String(r.base_url),
        authMode: String(r.auth_mode) as ProviderConfigDto['authMode'],
        hasApiKey: Boolean(dec),
        maskedApiKey: maskSecret(dec),
        config: JSON.parse(String(r.config_json || '{}')),
        isActive: Number(r.is_active) === 1,
        dryRunMode: Number(r.dry_run_mode) === 1,
        rateLimitRpm: Number(r.rate_limit_rpm || 30),
        lastVerifiedAt: String(r.last_verified_at || ''),
        createdAt: String(r.created_at),
      };
    });
  }

  public getActiveProviderRow(): Record<string, unknown> | null {
    return (
      (this.db.db.prepare('SELECT * FROM api_providers WHERE is_active = 1 LIMIT 1').get() as Record<string, unknown> | undefined) ||
      null
    );
  }

  public async upsertProvider(input: {
    id?: string;
    name: string;
    providerType: 'shrtfly_candidate' | 'custom_rest';
    baseUrl: string;
    authMode: 'query_api' | 'bearer_header' | 'x_api_key';
    apiKey?: string;
    config?: Record<string, unknown>;
    isActive?: boolean;
    dryRunMode?: boolean;
    rateLimitRpm?: number;
  }): Promise<ProviderConfigDto> {
    const url = await validateSafeExternalUrl(input.baseUrl, false);
    if (url.protocol !== 'https:') {
      throw new Error('ERR_VALIDATION: Monetization provider baseUrl must use HTTPS');
    }

    const id = input.id || crypto.randomUUID();
    const existing = this.db.db.prepare('SELECT * FROM api_providers WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    const now = new Date().toISOString();

    let encryptedCreds = existing ? String(existing.encrypted_credentials || '') : '';
    if (input.apiKey !== undefined && input.apiKey.trim() !== '') {
      encryptedCreds = this.vault.encrypt(input.apiKey.trim());
    }

    if (input.isActive) {
      this.db.db.prepare('UPDATE api_providers SET is_active = 0').run();
    }

    const configStr = JSON.stringify(
      input.config ??
        (existing ? JSON.parse(String(existing.config_json || '{}')) : { method: 'GET', urlParam: 'url', apiParam: 'api', responseUrlPath: 'shortenedUrl' })
    );

    if (existing) {
      this.db.db
        .prepare(
          `UPDATE api_providers SET name = ?, provider_type = ?, base_url = ?, auth_mode = ?, encrypted_credentials = ?,
           config_json = ?, is_active = ?, dry_run_mode = ?, rate_limit_rpm = ? WHERE id = ?`
        )
        .run(
          input.name.trim(),
          input.providerType,
          url.toString(),
          input.authMode,
          encryptedCreds,
          configStr,
          input.isActive === undefined ? Number(existing.is_active) : input.isActive ? 1 : 0,
          input.dryRunMode === undefined ? Number(existing.dry_run_mode) : input.dryRunMode ? 1 : 0,
          Math.max(1, Math.min(600, Number(input.rateLimitRpm ?? existing.rate_limit_rpm ?? 30))),
          id
        );
    } else {
      this.db.db
        .prepare(
          `INSERT INTO api_providers (id, name, provider_type, base_url, auth_mode, encrypted_credentials, config_json, is_active, dry_run_mode, rate_limit_rpm, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          input.name.trim(),
          input.providerType,
          url.toString(),
          input.authMode,
          encryptedCreds,
          configStr,
          input.isActive ? 1 : 0,
          input.dryRunMode === false ? 0 : 1,
          Math.max(1, Math.min(600, Number(input.rateLimitRpm ?? 30))),
          now
        );
    }

    this.db.recordAudit('providers', 'save', input.name, 'success');
    return this.listProviders().find((p) => p.id === id)!;
  }

  public async testProvider(id: string): Promise<{ ok: boolean; latencyMs: number; sampleShortUrl?: string; message: string }> {
    const row = this.db.db.prepare('SELECT * FROM api_providers WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!row) throw new Error('ERR_NOT_FOUND: Provider not found');

    const started = Date.now();
    if (Number(row.dry_run_mode) === 1) {
      const now = new Date().toISOString();
      this.db.db.prepare('UPDATE api_providers SET last_verified_at = ? WHERE id = ?').run(now, id);
      return {
        ok: true,
        latencyMs: Date.now() - started,
        sampleShortUrl: 'https://shrtfly.com/dryrun-demo',
        message: 'Dry-Run Mode active: adapter schema validated without outbound API call.',
      };
    }

    const res = await this.shortenWithProvider(row, 'https://example.com/mypanel-health-probe');
    this.db.db.prepare('UPDATE api_providers SET last_verified_at = ? WHERE id = ?').run(new Date().toISOString(), id);
    return {
      ok: true,
      latencyMs: Date.now() - started,
      sampleShortUrl: res.shortUrl,
      message: `Live provider verified (${res.shortUrl})`,
    };
  }

  public async shortenUrl(targetUrl: string, submissionId: string | null = null): Promise<{
    id: string;
    shortUrl: string;
    providerId: string;
    isDryRun: boolean;
  }> {
    const provider = this.getActiveProviderRow();
    if (!provider) {
      throw new Error('ERR_PROVIDER_FAILED: No active monetization provider configured');
    }

    const existing = this.db.db
      .prepare("SELECT * FROM monetized_links WHERE target_url = ? AND provider_id = ? AND status = 'ACTIVE' LIMIT 1")
      .get(targetUrl, String(provider.id)) as Record<string, unknown> | undefined;

    if (existing) {
      return {
        id: String(existing.id),
        shortUrl: String(existing.short_url),
        providerId: String(existing.provider_id),
        isDryRun: Number(existing.is_dry_run) === 1,
      };
    }

    let shortUrl = '';
    let providerLinkId = '';
    const isDryRun = Number(provider.dry_run_mode) === 1;

    if (isDryRun) {
      const code = crypto.createHash('sha256').update(targetUrl + Date.now()).digest('hex').slice(0, 8);
      shortUrl = `https://shrtfly.com/dry-${code}`;
      providerLinkId = `dry-${code}`;
    } else {
      const rpm = Number(provider.rate_limit_rpm || 30);
      if (!this.rateLimiter.allow(`provider:${provider.id}`, rpm, 60_000)) {
        throw new Error('ERR_RATE_LIMITED: Monetization provider RPM rate limit reached; retry queued');
      }
      const out = await this.shortenWithProvider(provider, targetUrl);
      shortUrl = out.shortUrl;
      providerLinkId = out.providerLinkId;
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db.db
      .prepare(
        `INSERT INTO monetized_links (id, provider_id, submission_id, target_url, short_url, provider_link_id, is_dry_run, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`
      )
      .run(id, String(provider.id), submissionId, targetUrl, shortUrl, providerLinkId, isDryRun ? 1 : 0, now);

    this.storage.appendLog('monetization', 'INFO', `Generated ${isDryRun ? 'Dry-Run ' : ''}monetized link ${shortUrl}`);
    return { id, shortUrl, providerId: String(provider.id), isDryRun };
  }

  private async shortenWithProvider(provider: Record<string, unknown>, targetUrl: string): Promise<{ shortUrl: string; providerLinkId: string }> {
    const apiKey = this.safeDecrypt(String(provider.encrypted_credentials || ''));
    if (!apiKey) {
      throw new Error('ERR_PROVIDER_FAILED: Provider API key is not configured');
    }

    const cfg = JSON.parse(String(provider.config_json || '{}')) as Record<string, any>;
    const method = String(cfg.method || 'GET').toUpperCase();
    const authMode = String(provider.auth_mode || 'query_api');
    const urlObj = new URL(String(provider.base_url));
    const headers: Record<string, string> = { Accept: 'application/json' };

    let body: string | undefined;
    if (method === 'GET') {
      urlObj.searchParams.set(String(cfg.urlParam || 'url'), targetUrl);
      if (authMode === 'query_api') {
        urlObj.searchParams.set(String(cfg.apiParam || 'api'), apiKey);
      } else if (authMode === 'bearer_header') {
        headers.Authorization = `Bearer ${apiKey}`;
      } else if (authMode === 'x_api_key') {
        headers['X-API-Key'] = apiKey;
      }
      if (cfg.extraParams && typeof cfg.extraParams === 'object') {
        for (const [k, v] of Object.entries(cfg.extraParams)) {
          urlObj.searchParams.set(k, String(v));
        }
      }
    } else {
      headers['Content-Type'] = 'application/json';
      if (authMode === 'bearer_header') headers.Authorization = `Bearer ${apiKey}`;
      else if (authMode === 'x_api_key') headers['X-API-Key'] = apiKey;
      body = JSON.stringify({
        [String(cfg.urlParam || 'url')]: targetUrl,
        ...(authMode === 'query_api' ? { [String(cfg.apiParam || 'api')]: apiKey } : {}),
      });
    }

    const resp = await fetch(urlObj.toString(), {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(8000),
    });
    const text = await resp.text();
    let parsed: Record<string, any> = {};
    try {
      parsed = JSON.parse(text) as Record<string, any>;
    } catch {
      if (text.trim().startsWith('https://')) {
        return { shortUrl: text.trim(), providerLinkId: text.trim().split('/').pop() || '' };
      }
      throw new Error(`ERR_PROVIDER_FAILED: Non-JSON response (${resp.status})`);
    }

    if (!resp.ok || parsed.status === 'error') {
      throw new Error(`ERR_PROVIDER_FAILED: ${parsed.result || parsed.message || `HTTP ${resp.status}`}`);
    }

    const keyPath = String(cfg.responseUrlPath || 'shortenedUrl').split('.');
    let cursor: any = parsed;
    for (const seg of keyPath) cursor = cursor?.[seg];
    const shortUrl = typeof cursor === 'string' ? cursor : parsed.shortenedUrl || parsed.shortlink || parsed.url;

    if (typeof shortUrl !== 'string' || !/^https?:\/\//i.test(shortUrl)) {
      throw new Error('ERR_PROVIDER_FAILED: Provider response missing valid shortened URL');
    }

    return {
      shortUrl,
      providerLinkId: String(parsed.id || shortUrl.split('/').pop() || ''),
    };
  }

  public listLinks(query = '') {
    const rows = this.db.db
      .prepare(
        `SELECT ml.*, p.name as provider_name,
         (SELECT raw_clicks FROM link_stats_snapshots s WHERE s.monetized_link_id = ml.id ORDER BY s.captured_at DESC LIMIT 1) as raw_clicks,
         (SELECT valid_monetized_views FROM link_stats_snapshots s WHERE s.monetized_link_id = ml.id ORDER BY s.captured_at DESC LIMIT 1) as valid_monetized_views,
         (SELECT reported_revenue_usd FROM link_stats_snapshots s WHERE s.monetized_link_id = ml.id ORDER BY s.captured_at DESC LIMIT 1) as reported_revenue_usd,
         (SELECT data_availability FROM link_stats_snapshots s WHERE s.monetized_link_id = ml.id ORDER BY s.captured_at DESC LIMIT 1) as data_availability
         FROM monetized_links ml
         LEFT JOIN api_providers p ON p.id = ml.provider_id
         ORDER BY ml.created_at DESC`
      )
      .all() as Array<Record<string, unknown>>;

    const q = query.trim().toLowerCase();
    return rows
      .filter((r) => !q || String(r.short_url).toLowerCase().includes(q) || String(r.target_url).toLowerCase().includes(q))
      .map((r) => ({
        id: String(r.id),
        providerId: String(r.provider_id),
        providerName: String(r.provider_name || 'Unknown'),
        submissionId: r.submission_id ? String(r.submission_id) : null,
        targetUrl: String(r.target_url),
        shortUrl: String(r.short_url),
        isDryRun: Number(r.is_dry_run) === 1,
        status: String(r.status),
        rawClicks: r.raw_clicks !== null && r.raw_clicks !== undefined ? Number(r.raw_clicks) : null,
        validMonetizedViews: r.valid_monetized_views !== null && r.valid_monetized_views !== undefined ? Number(r.valid_monetized_views) : null,
        reportedRevenueUsd: r.reported_revenue_usd !== null && r.reported_revenue_usd !== undefined ? Number(r.reported_revenue_usd) : null,
        dataAvailability: String(r.data_availability || 'unavailable'),
        createdAt: String(r.created_at),
      }));
  }

  public getCombinedEarningsSummary() {
    const provider = this.getActiveProviderRow();
    const cfg = provider ? (JSON.parse(String(provider.config_json || '{}')) as Record<string, any>) : {};
    const totalLinksRow = this.db.db.prepare('SELECT COUNT(*) as cnt FROM monetized_links').get() as { cnt: number };
    const withdrawals = this.listWithdrawals();
    const totalWithdrawn = withdrawals
      .filter((w) => w.status === 'PAID')
      .reduce((acc, w) => acc + Number(w.amount), 0);

    const statsSupported = Boolean(cfg.supportsStatsApi);
    return {
      centralAccountProvider: provider ? String(provider.name) : 'Not Configured',
      statsApiSupported: statsSupported,
      combinedBalanceUsd: null as number | null,
      combinedRevenueUsd: null as number | null,
      totalRawClicks: null as number | null,
      totalValidMonetizedViews: null as number | null,
      totalMonetizedLinks: Number(totalLinksRow.cnt || 0),
      totalPaidWithdrawalsUsd: totalWithdrawn,
      availabilityMessage: statsSupported
        ? 'Connected to provider stats API'
        : 'ShrtFly public developer API supports link shortening only; check balance & valid views on your ShrtFly Publisher Dashboard.',
    };
  }

  public listWithdrawals() {
    const rows = this.db.db.prepare('SELECT * FROM withdrawals ORDER BY requested_at DESC').all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      amount: Number(r.amount),
      currency: String(r.currency),
      payoutMethod: String(r.payout_method),
      upiIdMasked: String(r.upi_id_masked || ''),
      externalRef: String(r.external_ref || ''),
      notes: String(r.notes || ''),
      status: String(r.status) as 'PENDING' | 'PROCESSING' | 'PAID' | 'REJECTED',
      requestedAt: String(r.requested_at),
      updatedAt: String(r.updated_at),
    }));
  }

  public createWithdrawal(input: { amount: number; upiId?: string; payoutMethod?: string; notes?: string }) {
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('ERR_VALIDATION: Withdrawal amount must be greater than 0');
    }
    const method = (input.payoutMethod || 'UPI').toUpperCase();
    let maskedUpi = '';
    if (method === 'UPI') {
      const upi = (input.upiId || '').trim();
      if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}$/.test(upi)) {
        throw new Error('ERR_VALIDATION: Valid UPI ID (e.g. name@bank) is required for UPI withdrawals');
      }
      const [handle, bank] = upi.split('@');
      maskedUpi = `${handle.slice(0, 2)}***@${bank}`;
    }

    const provider = this.getActiveProviderRow();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db.db
      .prepare(
        `INSERT INTO withdrawals (id, provider_id, amount, currency, payout_method, upi_id_masked, notes, status, requested_at, updated_at)
         VALUES (?, ?, ?, 'USD', ?, ?, ?, 'PENDING', ?, ?)`
      )
      .run(id, provider ? String(provider.id) : null, amount, method, maskedUpi, (input.notes || '').trim(), now, now);

    this.db.recordAudit('withdrawals', 'create', `${method} $${amount}`, 'success');
    return this.listWithdrawals().find((w) => w.id === id)!;
  }

  public updateWithdrawalStatus(id: string, status: 'PENDING' | 'PROCESSING' | 'PAID' | 'REJECTED', externalRef = '') {
    if (!['PENDING', 'PROCESSING', 'PAID', 'REJECTED'].includes(status)) {
      throw new Error('ERR_VALIDATION: Invalid withdrawal status');
    }
    this.db.db
      .prepare('UPDATE withdrawals SET status = ?, external_ref = ?, updated_at = ? WHERE id = ?')
      .run(status, externalRef.trim(), new Date().toISOString(), id);
    this.db.recordAudit('withdrawals', 'update', id, 'success', { status });
    return this.listWithdrawals().find((w) => w.id === id);
  }

  private safeDecrypt(val: string): string {
    try {
      return this.vault.decrypt(val);
    } catch {
      return '';
    }
  }
}
