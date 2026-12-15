import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import { getRuntimeEnv } from './env.ts';
import { createPlatformContext, type PlatformContext } from './context.ts';
import { getSystemSnapshot } from './metrics.ts';
import { hashPassword, verifyPassword, redactSensitiveText } from './security.ts';
import type { BackupScope } from './backups.ts';

function sendJson(res: http.ServerResponse, status: number, payload: unknown, extraHeaders: Record<string, string | string[]> = {}): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

async function readRawBody(req: http.IncomingMessage, maxBytes = 250 * 1024 * 1024): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error(`ERR_VALIDATION: Request body exceeds ${Math.round(maxBytes / (1024 * 1024))} MB limit`);
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, any>> {
  const raw = (await readRawBody(req, 5 * 1024 * 1024)).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, any>;
}

function parseCookies(req: http.IncomingMessage): Record<string, string> {
  const header = req.headers.cookie || '';
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0) {
      out[part.slice(0, eq).trim()] = decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return out;
}

function getSessionUsername(ctx: PlatformContext, req: http.IncomingMessage): string | null {
  const token = parseCookies(req).mypanel_session;
  if (!token) return null;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const row = ctx.db.db
    .prepare('SELECT username, expires_at FROM admin_sessions WHERE token_hash = ?')
    .get(tokenHash) as { username: string; expires_at: string } | undefined;
  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    ctx.db.db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return row.username;
}

function isAuthRequired(ctx: PlatformContext, req: http.IncomingMessage): boolean {
  const adminCount = (ctx.db.db.prepare('SELECT COUNT(*) as cnt FROM admin_users').get() as { cnt: number }).cnt;
  if (adminCount === 0) return false; // Bootstrap needed
  const settings = ctx.config.getRawState().applied;
  const host = (req.headers.host || '').split(':')[0];
  const isLocal = host === '127.0.0.1' || host === 'localhost';
  if (!isLocal) return true; // Mandatory when accessed remotely/via domain tunnel
  return settings.security.requireAuthOnLocalhost;
}

/**
 * Parses simple multipart/form-data video uploads without external dependencies.
 */
function parseMultipart(body: Buffer, contentType: string): { fields: Record<string, string>; file?: { filename: string; mimeType: string; data: Buffer } } {
  const bMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!bMatch) throw new Error('ERR_VALIDATION: Missing multipart boundary');
  const boundary = `--${bMatch[1] || bMatch[2]}`;
  const boundaryBuf = Buffer.from(boundary);

  const fields: Record<string, string> = {};
  let file: { filename: string; mimeType: string; data: Buffer } | undefined;

  let pos = body.indexOf(boundaryBuf);
  while (pos !== -1) {
    const start = pos + boundaryBuf.length;
    if (body.slice(start, start + 2).toString() === '--') break;
    const headerStart = start + 2; // skip \r\n
    const headerEnd = body.indexOf(Buffer.from('\r\n\r\n'), headerStart);
    if (headerEnd === -1) break;

    const headerText = body.slice(headerStart, headerEnd).toString('utf8');
    const dataStart = headerEnd + 4;
    const nextBoundary = body.indexOf(boundaryBuf, dataStart);
    if (nextBoundary === -1) break;
    const dataEnd = nextBoundary - 2; // strip trailing \r\n
    const partData = body.slice(dataStart, Math.max(dataStart, dataEnd));

    const nameMatch = headerText.match(/name="([^"]+)"/i);
    const filenameMatch = headerText.match(/filename="([^"]*)"/i);
    const typeMatch = headerText.match(/Content-Type:\s*([^\r\n]+)/i);

    if (nameMatch) {
      if (filenameMatch && filenameMatch[1]) {
        file = {
          filename: filenameMatch[1],
          mimeType: (typeMatch?.[1] || 'video/mp4').trim(),
          data: partData,
        };
      } else {
        fields[nameMatch[1]] = partData.toString('utf8');
      }
    }
    pos = nextBoundary;
  }

  return { fields, file };
}

export function createBackendServer(ctx: PlatformContext, allowedOrigin = '*'): http.Server {
  return http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (origin && (allowedOrigin === '*' || origin === allowedOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = url.pathname;
    const method = req.method || 'GET';

    try {
      // --- Public Health & Auth Routes (API-001, API-002) ---
      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          service: 'my-panel-backend',
          version: '2.0.0',
          uptimeMs: Date.now() - ctx.startedAtMs,
        });
      }

      if (pathname === '/api/auth/me' && method === 'GET') {
        const adminCount = (ctx.db.db.prepare('SELECT COUNT(*) as cnt FROM admin_users').get() as { cnt: number }).cnt;
        const username = getSessionUsername(ctx, req);
        const authRequired = isAuthRequired(ctx, req);
        return sendJson(res, 200, {
          needsSetup: adminCount === 0,
          authRequired,
          authenticated: !authRequired || Boolean(username),
          username: username || (authRequired ? null : 'local-admin'),
        });
      }

      if (pathname === '/api/auth/setup' && method === 'POST') {
        const adminCount = (ctx.db.db.prepare('SELECT COUNT(*) as cnt FROM admin_users').get() as { cnt: number }).cnt;
        if (adminCount > 0) return sendJson(res, 409, { error: 'Admin account already initialized' });
        const body = await readJsonBody(req);
        const username = String(body.username || '').trim();
        const password = String(body.password || '');
        if (username.length < 3 || password.length < 6) {
          return sendJson(res, 400, { error: 'Username >= 3 chars and Password >= 6 chars required' });
        }
        const now = new Date().toISOString();
        ctx.db.db
          .prepare('INSERT INTO admin_users (id, username, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
          .run(crypto.randomUUID(), username, hashPassword(password), now, now);
        ctx.db.recordAudit('auth', 'setup_admin', username, 'success');
        return sendJson(res, 201, { ok: true, username });
      }

      if (pathname === '/api/auth/login' && method === 'POST') {
        const clientIp = req.socket.remoteAddress || 'unknown';
        if (!ctx.rateLimiter.allow(`login:${clientIp}`, 10, 60_000)) {
          return sendJson(res, 429, { error: 'ERR_RATE_LIMITED: Too many login attempts; wait 60s' });
        }
        const body = await readJsonBody(req);
        const username = String(body.username || '').trim();
        const password = String(body.password || '');
        const user = ctx.db.db.prepare('SELECT * FROM admin_users WHERE username = ?').get(username) as
          | { username: string; password_hash: string }
          | undefined;
        if (!user || !verifyPassword(password, user.password_hash)) {
          ctx.db.recordAudit('auth', 'login', username || 'unknown', 'failure', { clientIp }, 'SECURITY');
          return sendJson(res, 401, { error: 'ERR_UNAUTHORIZED: Invalid credentials' });
        }
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        const ttlHours = ctx.config.getRawState().applied.security.sessionTtlHours || 24;
        const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000).toISOString();
        ctx.db.db
          .prepare('INSERT INTO admin_sessions (id, token_hash, username, ip_addr, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
          .run(crypto.randomUUID(), tokenHash, user.username, clientIp, expiresAt, new Date().toISOString());
        ctx.db.recordAudit('auth', 'login', user.username, 'success', { clientIp });
        return sendJson(
          res,
          200,
          { ok: true, username: user.username },
          { 'Set-Cookie': `mypanel_session=${rawToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ttlHours * 3600}` }
        );
      }

      if (pathname === '/api/auth/logout' && method === 'POST') {
        const token = parseCookies(req).mypanel_session;
        if (token) {
          const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
          ctx.db.db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(tokenHash);
        }
        return sendJson(res, 200, { ok: true }, { 'Set-Cookie': 'mypanel_session=; Path=/; HttpOnly; Max-Age=0' });
      }

      // YouTube OAuth callback (handled before auth gate if browser redirected from Google)
      if (pathname === '/api/youtube/callback' && method === 'GET') {
        const code = url.searchParams.get('code');
        if (!code) return sendJson(res, 400, { error: 'Missing OAuth authorization code' });
        await ctx.youtube.exchangeOAuthCode(code);
        res.writeHead(302, { Location: '/youtube?connected=1' });
        res.end();
        return;
      }

      // Public Range Video Stream (for Hybrid Public Distribution)
      if (pathname.startsWith('/api/stream/') && method === 'GET') {
        const id = decodeURIComponent(pathname.replace('/api/stream/', ''));
        if (!ctx.videos.streamVideoRange(id, req, res)) {
          return sendJson(res, 404, { error: 'ERR_NOT_FOUND: Video stream unavailable' });
        }
        return;
      }

      // --- Session Auth Gate ---
      if (isAuthRequired(ctx, req) && !getSessionUsername(ctx, req)) {
        return sendJson(res, 401, { error: 'ERR_UNAUTHORIZED: Admin session required' });
      }

      // --- API-003: Overview Dashboard ---
      if (pathname === '/api/overview' && method === 'GET') {
        const metrics = getSystemSnapshot(ctx.storage, ctx.startedAtMs);
        const earnings = ctx.monetization.getCombinedEarningsSummary();
        const videos = ctx.videos.listVideos();
        const ytUploads = ctx.youtube.listUploads();
        const partners = ctx.partners.listPartners();
        const submissions = ctx.urlProcessor.listSubmissions();
        const jobs = ctx.db.db.prepare('SELECT state, COUNT(*) as cnt FROM background_jobs GROUP BY state').all() as Array<{
          state: string;
          cnt: number;
        }>;
        const jobCounts = Object.fromEntries(jobs.map((j) => [j.state, Number(j.cnt)]));
        const tg = ctx.telegram.getStatus();

        return sendJson(res, 200, {
          metrics,
          earnings,
          counts: {
            videos: videos.length,
            youtubePrivateUploads: ytUploads.length,
            activePartners: partners.filter((p) => p.status === 'active').length,
            maxPartners: 4,
            urlSubmissions: submissions.length,
            publishedTelegramPosts: tg.posts.filter((p) => p.publishStatus === 'PUBLISHED').length,
            jobs: jobCounts,
          },
          health: {
            youtubeConnected: ctx.youtube.getAuthStatus().connected,
            telegramConfigured: tg.hasBotToken && Boolean(tg.mainChannelId),
            pollingEnabled: tg.pollingEnabled,
          },
        });
      }

      // --- API-004: Video Manager ---
      if (pathname === '/api/videos' && method === 'GET') {
        return sendJson(res, 200, { videos: ctx.videos.listVideos() });
      }
      if (pathname === '/api/videos' && method === 'POST') {
        const ct = req.headers['content-type'] || '';
        const maxMb = ctx.config.getRawState().applied.general.maxVideoSizeMb || 500;
        const raw = await readRawBody(req, maxMb * 1024 * 1024);
        if (ct.includes('multipart/form-data')) {
          const parsed = parseMultipart(raw, ct);
          if (!parsed.file) return sendJson(res, 400, { error: 'ERR_VALIDATION: Missing video file field' });
          const created = await ctx.videos.saveUploadedVideo({
            filename: parsed.file.filename,
            mimeType: parsed.file.mimeType,
            title: parsed.fields.title || parsed.file.filename,
            description: parsed.fields.description || '',
            buffer: parsed.file.data,
          });
          return sendJson(res, 201, { video: created });
        }
        return sendJson(res, 400, { error: 'ERR_VALIDATION: Send multipart/form-data video upload' });
      }
      if (pathname.startsWith('/api/videos/') && method === 'DELETE') {
        const id = decodeURIComponent(pathname.replace('/api/videos/', ''));
        const body = await readJsonBody(req);
        return sendJson(res, 200, ctx.videos.deleteVideo(id, Boolean(body.confirmed)));
      }

      // --- API-005: YouTube Manager (Private-Only) ---
      if (pathname === '/api/youtube/status' && method === 'GET') {
        return sendJson(res, 200, {
          auth: ctx.youtube.getAuthStatus(),
          uploads: ctx.youtube.listUploads(),
        });
      }
      if (pathname === '/api/youtube/auth-url' && method === 'GET') {
        return sendJson(res, 200, { authUrl: ctx.youtube.buildOAuthUrl() });
      }
      if (pathname === '/api/youtube/exchange' && method === 'POST') {
        const body = await readJsonBody(req);
        await ctx.youtube.exchangeOAuthCode(String(body.code || ''));
        return sendJson(res, 200, { ok: true, auth: ctx.youtube.getAuthStatus() });
      }
      if (pathname === '/api/youtube/upload' && method === 'POST') {
        const body = await readJsonBody(req);
        const upload = ctx.youtube.queuePrivateUpload({
          videoId: String(body.videoId || ''),
          title: body.title,
          description: body.description,
          tags: body.tags,
          requestedPrivacy: body.privacyStatus,
        });
        return sendJson(res, 201, { upload });
      }
      if (pathname === '/api/youtube/disconnect' && method === 'POST') {
        const body = await readJsonBody(req);
        if (!body.confirmed) return sendJson(res, 400, { error: 'Disconnecting YouTube requires confirmation' });
        ctx.config.savePatch({ youtube: { refreshTokenEnc: '', accessTokenEnc: '', tokenExpiresAt: '' } }, true);
        return sendJson(res, 200, { ok: true });
      }

      // --- API-006: Telegram Manager ---
      if (pathname === '/api/telegram/status' && method === 'GET') {
        return sendJson(res, 200, ctx.telegram.getStatus());
      }
      if (pathname === '/api/telegram/config' && method === 'POST') {
        const body = await readJsonBody(req);
        const patch: Record<string, any> = {};
        if (body.botToken !== undefined && String(body.botToken).trim() !== '') {
          patch.botTokenEnc = ctx.vault.encrypt(String(body.botToken).trim());
        }
        for (const k of ['pollingEnabled', 'privateGroupChatId', 'mainChannelId', 'distributionMode', 'postTemplate', 'autoPublishEnabled']) {
          if (body[k] !== undefined) patch[k] = body[k];
        }
        const saved = ctx.config.savePatch({ telegram: patch }, true);
        if (!saved.ok) return sendJson(res, 400, { error: saved.error });
        return sendJson(res, 200, ctx.telegram.getStatus());
      }
      if (pathname === '/api/telegram/test' && method === 'POST') {
        return sendJson(res, 200, await ctx.telegram.testBotAndChannels());
      }
      if (pathname === '/api/telegram/poll-once' && method === 'POST') {
        return sendJson(res, 200, await ctx.telegram.pollPartnerGroupOnce());
      }

      // --- API-007: Partner Management (Max 4 Whitelist) ---
      if (pathname === '/api/partners' && method === 'GET') {
        return sendJson(res, 200, { partners: ctx.partners.listPartners(), activeCount: ctx.partners.activeCount(), maxActive: 4 });
      }
      if (pathname === '/api/partners' && method === 'POST') {
        const body = await readJsonBody(req);
        try {
          const partner = ctx.partners.addPartner(body as { telegramUserId: number; telegramUsername?: string; displayName: string });
          return sendJson(res, 201, { partner });
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          return sendJson(res, msg.includes('ERR_PARTNER_LIMIT_REACHED') ? 409 : 400, { error: msg });
        }
      }
      if (pathname.startsWith('/api/partners/') && method === 'PATCH') {
        const id = decodeURIComponent(pathname.replace('/api/partners/', ''));
        const body = await readJsonBody(req);
        try {
          return sendJson(res, 200, { partner: ctx.partners.updatePartner(id, body) });
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          return sendJson(res, msg.includes('ERR_PARTNER_LIMIT_REACHED') ? 409 : 400, { error: msg });
        }
      }
      if (pathname.startsWith('/api/partners/') && method === 'DELETE') {
        const id = decodeURIComponent(pathname.replace('/api/partners/', ''));
        const body = await readJsonBody(req);
        return sendJson(res, 200, ctx.partners.removePartner(id, Boolean(body.confirmed)));
      }

      // --- API-008: URL Processing Engine ---
      if (pathname === '/api/urls' && method === 'GET') {
        return sendJson(res, 200, { submissions: ctx.urlProcessor.listSubmissions() });
      }
      if (pathname === '/api/urls/process' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = await ctx.telegram.processUrlAndPublish({
          partnerId: body.partnerId || null,
          rawUrl: String(body.url || ''),
          fallbackCaption: body.fallbackCaption || '',
          videoId: body.videoId || null,
        });
        return sendJson(res, 200, result);
      }

      // --- API-009: Monetized Links ---
      if (pathname === '/api/links' && method === 'GET') {
        const q = url.searchParams.get('q') || '';
        return sendJson(res, 200, { links: ctx.monetization.listLinks(q) });
      }
      if (pathname.startsWith('/api/links/') && method === 'PATCH') {
        const id = decodeURIComponent(pathname.replace('/api/links/', ''));
        const body = await readJsonBody(req);
        if (!['ACTIVE', 'DISABLED'].includes(String(body.status))) {
          return sendJson(res, 400, { error: 'ERR_VALIDATION: status must be ACTIVE or DISABLED' });
        }
        ctx.db.db.prepare('UPDATE monetized_links SET status = ? WHERE id = ?').run(String(body.status), id);
        return sendJson(res, 200, { ok: true });
      }

      // --- API-010 & API-011: Combined Earnings & Withdrawals ---
      if (pathname === '/api/earnings' && method === 'GET') {
        return sendJson(res, 200, ctx.monetization.getCombinedEarningsSummary());
      }
      if (pathname === '/api/withdrawals' && method === 'GET') {
        return sendJson(res, 200, { withdrawals: ctx.monetization.listWithdrawals() });
      }
      if (pathname === '/api/withdrawals' && method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 201, { withdrawal: ctx.monetization.createWithdrawal(body as { amount: number; upiId?: string; payoutMethod?: string; notes?: string }) });
      }
      if (pathname.startsWith('/api/withdrawals/') && method === 'PATCH') {
        const id = decodeURIComponent(pathname.replace('/api/withdrawals/', ''));
        const body = await readJsonBody(req);
        return sendJson(res, 200, { withdrawal: ctx.monetization.updateWithdrawalStatus(id, body.status, body.externalRef) });
      }

      // --- API-012: API Provider Settings ---
      if (pathname === '/api/providers' && method === 'GET') {
        return sendJson(res, 200, { providers: ctx.monetization.listProviders() });
      }
      if (pathname === '/api/providers' && method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { provider: await ctx.monetization.upsertProvider(body as any) });
      }
      if (pathname.startsWith('/api/providers/') && pathname.endsWith('/test') && method === 'POST') {
        const id = decodeURIComponent(pathname.slice('/api/providers/'.length, -'/test'.length));
        return sendJson(res, 200, await ctx.monetization.testProvider(id));
      }

      // --- API-013: System Monitoring & Backups ---
      if (pathname === '/api/system/metrics' && method === 'GET') {
        return sendJson(res, 200, {
          metrics: getSystemSnapshot(ctx.storage, ctx.startedAtMs),
          backups: ctx.backups.listBackups(),
        });
      }
      if (pathname === '/api/system/backup' && method === 'POST') {
        const body = await readJsonBody(req);
        const scopes = (Array.isArray(body.scopes) ? body.scopes : ['databases', 'configuration', 'metadata']) as BackupScope[];
        return sendJson(res, 201, { backup: ctx.backups.createBackup(scopes) });
      }
      if (pathname === '/api/system/restore' && method === 'POST') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, ctx.backups.restoreBackup(String(body.id || ''), Boolean(body.confirmed)));
      }

      // --- API-014: Background Jobs ---
      if (pathname === '/api/jobs' && method === 'GET') {
        const state = url.searchParams.get('state') || '';
        const rows = state
          ? ctx.db.db.prepare('SELECT * FROM background_jobs WHERE state = ? ORDER BY created_at DESC LIMIT 100').all(state)
          : ctx.db.db.prepare('SELECT * FROM background_jobs ORDER BY created_at DESC LIMIT 100').all();
        return sendJson(res, 200, { jobs: rows });
      }
      if (pathname.startsWith('/api/jobs/') && pathname.endsWith('/retry') && method === 'POST') {
        const id = decodeURIComponent(pathname.slice('/api/jobs/'.length, -'/retry'.length));
        const now = new Date().toISOString();
        ctx.db.db.prepare("UPDATE background_jobs SET state = 'RETRYING', next_run_at = ?, updated_at = ? WHERE id = ?").run(now, now, id);
        return sendJson(res, 200, { ok: true });
      }
      if (pathname.startsWith('/api/jobs/') && pathname.endsWith('/cancel') && method === 'POST') {
        const id = decodeURIComponent(pathname.slice('/api/jobs/'.length, -'/cancel'.length));
        ctx.db.db.prepare("UPDATE background_jobs SET state = 'CANCELLED', updated_at = ? WHERE id = ?").run(new Date().toISOString(), id);
        return sendJson(res, 200, { ok: true });
      }

      // --- API-015: Activity Logs ---
      if (pathname === '/api/logs' && method === 'GET') {
        const cat = url.searchParams.get('category') || '';
        const sev = url.searchParams.get('severity') || '';
        let sql = 'SELECT * FROM activity_logs WHERE 1=1';
        const params: string[] = [];
        if (cat) {
          sql += ' AND category = ?';
          params.push(cat);
        }
        if (sev) {
          sql += ' AND severity = ?';
          params.push(sev);
        }
        sql += ' ORDER BY id DESC LIMIT 200';
        return sendJson(res, 200, { logs: ctx.db.db.prepare(sql).all(...params), files: ctx.storage.listLogFiles() });
      }
      if (pathname === '/api/logs/export' && method === 'GET') {
        const rows = ctx.db.db.prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 1000').all();
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="mypanel-activity-logs.json"',
        });
        res.end(JSON.stringify(rows, null, 2));
        return;
      }

      // --- API-016: Settings (General, Security, YouTube Creds) ---
      if (pathname === '/api/settings' && method === 'GET') {
        return sendJson(res, 200, ctx.config.getSanitizedState());
      }
      if (pathname === '/api/settings/save' && method === 'POST') {
        const body = await readJsonBody(req);
        if (body.youtube?.clientSecret) {
          body.youtube.clientSecretEnc = ctx.vault.encrypt(String(body.youtube.clientSecret));
          delete body.youtube.clientSecret;
        }
        if (body.telegram?.botToken) {
          body.telegram.botTokenEnc = ctx.vault.encrypt(String(body.telegram.botToken));
          delete body.telegram.botToken;
        }
        const saved = ctx.config.savePatch(body, false);
        if (!saved.ok) return sendJson(res, 400, { error: saved.error });
        return sendJson(res, 200, saved.state);
      }
      if (pathname === '/api/settings/apply' && method === 'POST') {
        return sendJson(res, 200, ctx.config.applySaved());
      }

      return sendJson(res, 404, { error: `ERR_NOT_FOUND: Unknown endpoint ${method} ${pathname}` });
    } catch (err) {
      const msg = redactSensitiveText(err instanceof Error ? err.message : String(err));
      const status = msg.startsWith('ERR_SSRF_BLOCKED') ? 422 : msg.startsWith('ERR_NOT_FOUND') ? 404 : msg.startsWith('ERR_RATE_LIMITED') ? 429 : 400;
      ctx.storage.appendLog('backend', 'ERROR', `${method} ${pathname}: ${msg}`);
      return sendJson(res, status, { error: msg });
    }
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain || process.argv[1]?.endsWith('server.mjs')) {
  const env = getRuntimeEnv();
  const ctx = createPlatformContext(env.dataDir);
  const srv = createBackendServer(ctx, env.frontendOrigin);
  srv.listen(env.backendPort, env.backendHost, () => {
    console.log(`MY PANEL Backend API listening on http://${env.backendHost}:${env.backendPort}`);
  });
}
