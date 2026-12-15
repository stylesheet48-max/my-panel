import { getRuntimeEnv } from '../server/env.ts';
import { createPlatformContext, type PlatformContext } from '../server/context.ts';

/**
 * Independent Background Automation Worker (MASTER-PRD Chapter 26):
 * 1. Recovers stale RUNNING locks on startup (Termux crash recovery).
 * 2. Polls Private Partner Telegram Group (4-partner whitelist).
 * 3. Executes durable background_jobs (YouTube Private Upload, URL Monetization, Telegram Main Publish).
 */
export async function processNextJob(ctx: PlatformContext): Promise<boolean> {
  const now = new Date().toISOString();
  const job = ctx.db.db
    .prepare(
      `SELECT * FROM background_jobs
       WHERE state IN ('PENDING', 'RETRYING') AND next_run_at <= ?
       ORDER BY created_at ASC LIMIT 1`
    )
    .get(now) as Record<string, unknown> | undefined;

  if (!job) return false;

  const jobId = String(job.id);
  const attempts = Number(job.attempts || 0) + 1;
  const maxAttempts = Number(job.max_attempts || 4);
  const claim = ctx.db.db
    .prepare("UPDATE background_jobs SET state = 'RUNNING', attempts = ?, updated_at = ? WHERE id = ? AND state IN ('PENDING', 'RETRYING')")
    .run(attempts, now, jobId);

  if (Number(claim.changes || 0) === 0) return false;

  const payload = JSON.parse(String(job.payload_json || '{}')) as Record<string, any>;
  try {
    const jobType = String(job.job_type);
    if (jobType === 'YOUTUBE_RESUMABLE_UPLOAD') {
      await ctx.youtube.executeResumableUpload(String(payload.uploadRecordId));
    } else if (jobType === 'URL_EXTRACT_AND_MONETIZE') {
      await ctx.telegram.processUrlAndPublish(payload as { partnerId: string | null; telegramMessageId?: number | null; rawUrl: string; fallbackCaption?: string; videoId?: string | null });
    } else if (jobType === 'TELEGRAM_MAIN_PUBLISH') {
      await ctx.telegram.publishToMainChannel(payload as any);
    }

    ctx.db.db
      .prepare("UPDATE background_jobs SET state = 'COMPLETED', progress_percent = 100, error_message = '', updated_at = ? WHERE id = ?")
      .run(new Date().toISOString(), jobId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const nextState = attempts >= maxAttempts ? 'FAILED' : 'RETRYING';
    const backoffMs = Math.min(300_000, 5000 * Math.pow(2, attempts - 1));
    const nextRun = new Date(Date.now() + backoffMs).toISOString();
    ctx.db.db
      .prepare('UPDATE background_jobs SET state = ?, next_run_at = ?, error_message = ?, updated_at = ? WHERE id = ?')
      .run(nextState, nextRun, msg.slice(0, 500), new Date().toISOString(), jobId);
    ctx.storage.appendLog('worker', 'ERROR', `Job ${jobId} (${job.job_type}) ${nextState}: ${msg}`);
  }
  return true;
}

async function runWorkerLoop() {
  const env = getRuntimeEnv();
  const ctx = createPlatformContext(env.dataDir);
  const recovered = ctx.db.recoverStaleJobs();
  if (recovered > 0) {
    ctx.storage.appendLog('worker', 'WARN', `Recovered ${recovered} stale RUNNING jobs on startup`);
  }
  console.log(`MY PANEL Background Worker started (dataDir=${env.dataDir})`);

  let running = true;
  process.on('SIGINT', () => {
    running = false;
  });
  process.on('SIGTERM', () => {
    running = false;
  });

  while (running) {
    try {
      await ctx.telegram.pollPartnerGroupOnce();
      let more = true;
      while (more && running) {
        more = await processNextJob(ctx);
      }
    } catch (err) {
      ctx.storage.appendLog('worker', 'ERROR', err instanceof Error ? err.message : String(err));
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
  ctx.db.close();
}

const isMain = process.argv[1]?.endsWith('worker.mjs') || process.argv[1]?.endsWith('worker/index.ts');
if (isMain) {
  void runWorkerLoop();
}
