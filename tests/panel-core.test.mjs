import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
    srv.on('error', reject);
  });
}

async function waitForHttp(url, timeoutMs = 10000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status < 500) return res;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

test('MY PANEL 2.0: 3-process architecture, security, 4-partner cap, YT private lock, SSRF & monetization', async (t) => {
  const tmpDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mypanel-v2-test-'));
  const backendPort = await getFreePort();
  const frontendPort = await getFreePort();
  const env = {
    ...process.env,
    NODE_ENV: 'test',
    DATA_DIR: tmpDataDir,
    BACKEND_HOST: '127.0.0.1',
    BACKEND_PORT: String(backendPort),
    FRONTEND_HOST: '127.0.0.1',
    FRONTEND_PORT: String(frontendPort),
    BACKEND_URL: `http://127.0.0.1:${backendPort}`,
  };

  const backendProc = spawn('node', [path.join(ROOT, 'dist/server.mjs')], { cwd: ROOT, env, stdio: 'pipe' });
  const workerProc = spawn('node', [path.join(ROOT, 'dist/worker.mjs')], { cwd: ROOT, env, stdio: 'pipe' });
  const frontendProc = spawn('node', [path.join(ROOT, 'dist/frontend.mjs')], { cwd: ROOT, env, stdio: 'pipe' });

  t.after(async () => {
    backendProc.kill('SIGTERM');
    workerProc.kill('SIGTERM');
    frontendProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 250));
    await fs.rm(tmpDataDir, { recursive: true, force: true });
  });

  const backendUrl = `http://127.0.0.1:${backendPort}`;
  const frontendUrl = `http://127.0.0.1:${frontendPort}`;

  const healthRes = await waitForHttp(`${backendUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.ok, true);
  assert.equal(healthJson.service, 'my-panel-backend');

  const frontRes = await waitForHttp(`${frontendUrl}/overview`);
  assert.equal(frontRes.status, 200);
  const frontHtml = await frontRes.text();
  assert.match(frontHtml, /<div id="root"><\/div>/i);

  // Verify Frontend proxies /api/overview to Backend cleanly
  const proxyOverview = await fetch(`${frontendUrl}/api/overview`);
  assert.equal(proxyOverview.status, 200);
  const ov = await proxyOverview.json();
  assert.equal(ov.counts.maxPartners, 4);
  assert.equal(ov.metrics.ram.totalBytes > 0, true);

  // 1. Strict 4-partner whitelist enforcement (no 5th active partner, no per-partner revenue dashboards)
  for (let i = 1; i <= 4; i += 1) {
    const res = await fetch(`${frontendUrl}/api/partners`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        telegramUserId: 100000 + i,
        telegramUsername: `partner_${i}`,
        displayName: `Partner ${i}`,
      }),
    });
    assert.equal(res.status, 201, `Partner ${i} should be added`);
  }

  const p5 = await fetch(`${frontendUrl}/api/partners`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ telegramUserId: 100005, displayName: 'Partner 5' }),
  });
  assert.equal(p5.status, 409);
  const p5Json = await p5.json();
  assert.match(p5Json.error, /ERR_PARTNER_LIMIT_REACHED/);

  const partnersRes = await fetch(`${frontendUrl}/api/partners`);
  const partnersList = await partnersRes.json();
  assert.equal(partnersList.activeCount, 4);
  assert.equal('earnings' in partnersList.partners[0], false);

  // 2. Upload Video, test HTTP 206 Range Streaming, and enforce YouTube Private-Only lock
  const form = new FormData();
  form.append('title', 'Test Clip');
  form.append('description', 'Range stream check');
  form.append('file', new Blob([Buffer.from('0123456789ABCDEF'.repeat(64))], { type: 'video/mp4' }), 'clip.mp4');
  const upRes = await fetch(`${frontendUrl}/api/videos`, { method: 'POST', body: form });
  assert.equal(upRes.status, 201);
  const upJson = await upRes.json();
  assert.ok(upJson.video.id);

  const rangeRes = await fetch(`${frontendUrl}/api/stream/${upJson.video.id}`, {
    headers: { Range: 'bytes=0-15' },
  });
  assert.equal(rangeRes.status, 206);
  assert.equal(await rangeRes.text(), '0123456789ABCDEF');

  const ytNonPrivate = await fetch(`${frontendUrl}/api/youtube/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ videoId: upJson.video.id, privacyStatus: 'public' }),
  });
  assert.equal(ytNonPrivate.status, 400);
  const ytErr = await ytNonPrivate.json();
  assert.match(ytErr.error, /strictly locked to privacyStatus: "private"/i);

  // 3. SSRF Guard blocks loopback URL processing
  const ssrfRes = await fetch(`${frontendUrl}/api/urls/process`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: `http://127.0.0.1:${backendPort}/api/health`, fallbackCaption: 'Bad local SSRF' }),
  });
  assert.equal(ssrfRes.status, 422);
  assert.match((await ssrfRes.json()).error, /ERR_SSRF_BLOCKED/);

  // 4. ShrtFly Dry-Run link creation & duplicate detection
  const proc1 = await fetch(`${frontendUrl}/api/urls/process`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      fallbackCaption: 'Partner Test Clip',
    }),
  });
  assert.equal(proc1.status, 200);
  const proc1Json = await proc1.json();
  assert.equal(proc1Json.status, 'MONETIZED_READY');
  assert.match(proc1Json.shortUrl, /\/dry-[0-9a-f]+/i);

  const procDup = await fetch(`${frontendUrl}/api/urls/process`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      fallbackCaption: 'Partner Test Clip Duplicate',
    }),
  });
  assert.equal(procDup.status, 200);
  assert.equal((await procDup.json()).status, 'DUPLICATE_SKIPPED');

  // 5. UPI Withdrawal validation, masking, and combined balance update
  const badUpi = await fetch(`${frontendUrl}/api/withdrawals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: 25, payoutMethod: 'UPI', upiId: 'invalid-upi' }),
  });
  assert.equal(badUpi.status, 400);

  const okUpi = await fetch(`${frontendUrl}/api/withdrawals`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: 42.5, payoutMethod: 'UPI', upiId: 'teamleader@okaxis', notes: 'Team payout #1' }),
  });
  assert.equal(okUpi.status, 201);
  const okUpiJson = await okUpi.json();
  assert.equal(okUpiJson.withdrawal.upiIdMasked, 'te***@okaxis');

  const markPaid = await fetch(`${frontendUrl}/api/withdrawals/${okUpiJson.withdrawal.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'PAID', externalRef: 'UTR99887766' }),
  });
  assert.equal(markPaid.status, 200);

  const ovAfter = await (await fetch(`${frontendUrl}/api/overview`)).json();
  assert.equal(ovAfter.earnings.totalPaidWithdrawalsUsd, 42.5);

  // 6. Settings Save vs Apply + Verified Backup + SecretVault AES-256-GCM persistence
  await fetch(`${frontendUrl}/api/settings/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ general: { platformName: 'MY PANEL PRO' }, telegram: { botToken: '123456:SECRET_TOKEN' } }),
  });
  const cfgBeforeApply = await (await fetch(`${frontendUrl}/api/settings`)).json();
  assert.equal(cfgBeforeApply.hasPendingApply, true);
  assert.equal(cfgBeforeApply.saved.general.platformName, 'MY PANEL PRO');
  assert.equal(cfgBeforeApply.applied.general.platformName, 'MY PANEL');
  assert.equal('botToken' in cfgBeforeApply.saved.telegram, false);
  assert.equal(cfgBeforeApply.saved.telegram.hasBotToken, true);

  await fetch(`${frontendUrl}/api/settings/apply`, { method: 'POST', body: '{}' });
  const cfgAfterApply = await (await fetch(`${frontendUrl}/api/settings`)).json();
  assert.equal(cfgAfterApply.hasPendingApply, false);
  assert.equal(cfgAfterApply.applied.general.platformName, 'MY PANEL PRO');

  const bkRes = await fetch(`${frontendUrl}/api/system/backup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scopes: ['databases', 'configuration', 'metadata'] }),
  });
  assert.equal(bkRes.status, 201);
  const bkJson = await bkRes.json();
  assert.equal(bkJson.backup.verified, true);
});
