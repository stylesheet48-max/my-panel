import fs from 'node:fs';
import crypto from 'node:crypto';
import type { PanelDatabase } from './db.ts';
import type { StorageManager } from './storage.ts';
import type { ConfigManager } from './config.ts';
import type { PartnerService } from './partners.ts';
import { detectUrlsInText, type UrlProcessorService } from './urlProcessor.ts';
import type { MonetizationService } from './monetization.ts';

const TELEGRAM_MAX_NATIVE_BYTES = 50 * 1024 * 1024; // 50 MB Bot API limit

export class TelegramAutomationService {
  private readonly db: PanelDatabase;
  private readonly storage: StorageManager;
  private readonly config: ConfigManager;
  private readonly partners: PartnerService;
  private readonly urlProcessor: UrlProcessorService;
  private readonly monetization: MonetizationService;

  constructor(
    db: PanelDatabase,
    storage: StorageManager,
    config: ConfigManager,
    partners: PartnerService,
    urlProcessor: UrlProcessorService,
    monetization: MonetizationService
  ) {
    this.db = db;
    this.storage = storage;
    this.config = config;
    this.partners = partners;
    this.urlProcessor = urlProcessor;
    this.monetization = monetization;
  }

  private getBotToken(): string {
    const enc = this.config.getRawState().applied.telegram.botTokenEnc;
    return enc ? this.config.vault.decrypt(enc) : '';
  }

  public getStatus() {
    const tg = this.config.getRawState().applied.telegram;
    return {
      hasBotToken: Boolean(tg.botTokenEnc),
      pollingEnabled: tg.pollingEnabled,
      privateGroupChatId: tg.privateGroupChatId,
      mainChannelId: tg.mainChannelId,
      distributionMode: tg.distributionMode,
      postTemplate: tg.postTemplate,
      autoPublishEnabled: tg.autoPublishEnabled,
      lastOffset: tg.lastOffset,
      posts: this.listPosts(),
    };
  }

  public listPosts() {
    const rows = this.db.db
      .prepare(
        `SELECT tp.*, ml.short_url, u.platform, u.extracted_title
         FROM telegram_posts tp
         LEFT JOIN monetized_links ml ON ml.id = tp.monetized_link_id
         LEFT JOIN url_submissions u ON u.id = tp.submission_id
         ORDER BY tp.published_at DESC LIMIT 100`
      )
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      channelId: String(r.channel_id),
      telegramMessageId: r.telegram_message_id ? Number(r.telegram_message_id) : null,
      distributionMode: String(r.distribution_mode),
      shortUrl: String(r.short_url || ''),
      platform: String(r.platform || ''),
      title: String(r.extracted_title || ''),
      captionPreview: String(r.caption_preview || ''),
      publishStatus: String(r.publish_status),
      errorMessage: String(r.error_message || ''),
      publishedAt: String(r.published_at),
    }));
  }

  public async testBotAndChannels() {
    const token = this.getBotToken();
    if (!token) throw new Error('ERR_VALIDATION: Telegram Bot Token is not configured');

    const meResp = await fetch(`https://api.telegram.org/bot${token}/getMe`, { signal: AbortSignal.timeout(6000) });
    const me = (await meResp.json()) as { ok: boolean; result?: { id: number; username?: string }; description?: string };
    if (!meResp.ok || !me.ok || !me.result) {
      throw new Error(`Telegram getMe failed: ${me.description || meResp.status}`);
    }

    const tg = this.config.getRawState().applied.telegram;
    let mainChannelOk = false;
    let mainChannelNote = 'Main Channel ID not configured';
    if (tg.mainChannelId) {
      const memberResp = await fetch(
        `https://api.telegram.org/bot${token}/getChatMember?chat_id=${encodeURIComponent(tg.mainChannelId)}&user_id=${me.result.id}`,
        { signal: AbortSignal.timeout(6000) }
      );
      const member = (await memberResp.json()) as { ok: boolean; result?: { status?: string; can_post_messages?: boolean }; description?: string };
      mainChannelOk = Boolean(member.ok && member.result?.status === 'administrator');
      mainChannelNote = mainChannelOk
        ? 'Bot verified as Main Channel administrator'
        : `Channel check: ${member.description || member.result?.status || 'Not administrator'}`;
    }

    return {
      ok: true,
      botUsername: me.result.username ? `@${me.result.username}` : String(me.result.id),
      mainChannelOk,
      mainChannelNote,
    };
  }

  /**
   * Polls Telegram Bot API getUpdates once for Private Partner Group messages and enforces the 4-partner whitelist.
   */
  public async pollPartnerGroupOnce(): Promise<{ processed: number; rejected: number }> {
    const tg = this.config.getRawState().applied.telegram;
    const token = this.getBotToken();
    if (!tg.pollingEnabled || !token || !tg.privateGroupChatId) {
      return { processed: 0, rejected: 0 };
    }

    const resp = await fetch(
      `https://api.telegram.org/bot${token}/getUpdates?offset=${tg.lastOffset}&timeout=5&allowed_updates=${encodeURIComponent('["message"]')}`,
      { signal: AbortSignal.timeout(10000) }
    );
    const data = (await resp.json()) as { ok: boolean; result?: Array<Record<string, any>> };
    if (!resp.ok || !data.ok || !Array.isArray(data.result)) return { processed: 0, rejected: 0 };

    let nextOffset = tg.lastOffset;
    let processed = 0;
    let rejected = 0;

    for (const upd of data.result) {
      nextOffset = Math.max(nextOffset, Number(upd.update_id) + 1);
      const msg = upd.message;
      if (!msg || !msg.chat || String(msg.chat.id) !== tg.privateGroupChatId.trim()) continue;

      const senderId = Number(msg.from?.id || 0);
      const partner = senderId ? this.partners.findActiveByTelegramUserId(senderId) : null;
      if (!partner) {
        rejected += 1;
        this.db.recordAudit(
          'telegram',
          'unauthorized_group_message',
          `chat:${msg.chat.id}`,
          'blocked',
          { telegramUserId: senderId, username: msg.from?.username || '' },
          'SECURITY',
          'telegram_user',
          String(senderId)
        );
        this.storage.appendLog('telegram', 'SECURITY', `Rejected unauthorized message from tg_user=${senderId}`);
        continue;
      }

      const rawText = String(msg.text || msg.caption || '');
      const urls = new Set(detectUrlsInText(rawText));
      for (const ent of [...(msg.entities || []), ...(msg.caption_entities || [])]) {
        if (ent?.type === 'text_link' && ent?.url) urls.add(String(ent.url));
      }

      for (const rawUrl of urls) {
        this.db.enqueueJob('URL_EXTRACT_AND_MONETIZE', `tgmsg:${msg.message_id}:${rawUrl}`, {
          partnerId: partner.id,
          telegramMessageId: msg.message_id,
          rawUrl,
          fallbackCaption: rawText,
        });
        processed += 1;
      }
    }

    if (nextOffset !== tg.lastOffset) {
      this.config.savePatch({ telegram: { lastOffset: nextOffset } }, true);
    }
    return { processed, rejected };
  }

  /**
   * Executes URL extraction -> Monetized link generation -> Auto-Publish to Main Channel.
   */
  public async processUrlAndPublish(payload: {
    partnerId: string | null;
    telegramMessageId?: number | null;
    rawUrl: string;
    fallbackCaption?: string;
    videoId?: string | null;
  }) {
    const strictSsrf = this.config.getRawState().applied.security.strictSsrfProtection;
    const submission = await this.urlProcessor.ingestUrlSubmission({
      partnerId: payload.partnerId,
      telegramMessageId: payload.telegramMessageId,
      rawUrl: payload.rawUrl,
      fallbackCaption: payload.fallbackCaption,
      strictSsrf,
    });

    if (submission.duplicate) {
      return { status: 'DUPLICATE_SKIPPED', submissionId: submission.id };
    }

    const link = await this.monetization.shortenUrl(submission.canonicalUrl, submission.id);

    const tg = this.config.getRawState().applied.telegram;
    if (!tg.autoPublishEnabled || !tg.mainChannelId || !this.getBotToken()) {
      return { status: 'MONETIZED_READY', submissionId: submission.id, shortUrl: link.shortUrl };
    }

    const publishJob = this.db.enqueueJob(
      'TELEGRAM_MAIN_PUBLISH',
      `publish:${submission.id}:${tg.mainChannelId}`,
      {
        submissionId: submission.id,
        monetizedLinkId: link.id,
        videoId: payload.videoId || null,
        title: submission.title || 'New Video',
        description: submission.description || '',
        thumbnailRelPath: submission.thumbnailRelPath || '',
        shortUrl: link.shortUrl,
      }
    );

    return {
      status: 'QUEUED_FOR_MAIN_CHANNEL',
      submissionId: submission.id,
      shortUrl: link.shortUrl,
      publishJobId: publishJob.id,
    };
  }

  public async publishToMainChannel(payload: {
    submissionId: string | null;
    monetizedLinkId: string;
    videoId?: string | null;
    title: string;
    description: string;
    thumbnailRelPath?: string;
    shortUrl: string;
  }) {
    const tg = this.config.getRawState().applied.telegram;
    const token = this.getBotToken();
    if (!token || !tg.mainChannelId) {
      throw new Error('ERR_VALIDATION: Main Channel ID and Bot Token must be configured');
    }

    const caption = tg.postTemplate
      .replace(/\{title\}/g, payload.title)
      .replace(/\{description\}/g, payload.description)
      .replace(/\{short_link\}/g, payload.shortUrl)
      .trim()
      .slice(0, 1024);

    const replyMarkup = JSON.stringify({
      inline_keyboard: [[{ text: '▶ Watch Video', url: payload.shortUrl }]],
    });

    let telegramMessageId: number | null = null;
    let telegramFileId = '';
    let usedMode = tg.distributionMode;

    // Hybrid / Native <= 50 MB local video upload if videoId provided
    if (payload.videoId && (tg.distributionMode === 'hybrid' || tg.distributionMode === 'telegram_native')) {
      const video = this.db.db.prepare('SELECT * FROM videos WHERE id = ?').get(payload.videoId) as Record<string, unknown> | undefined;
      if (video) {
        const videoPath = this.storage.safeResolve('videos', String(video.file_rel_path));
        if (fs.existsSync(videoPath) && fs.statSync(videoPath).size <= TELEGRAM_MAX_NATIVE_BYTES) {
          const form = new FormData();
          form.append('chat_id', tg.mainChannelId);
          form.append('caption', caption);
          form.append('reply_markup', replyMarkup);
          form.append('video', new Blob([fs.readFileSync(videoPath)]), String(video.file_rel_path));
          const resp = await fetch(`https://api.telegram.org/bot${token}/sendVideo`, { method: 'POST', body: form });
          const resJson = (await resp.json()) as { ok: boolean; result?: { message_id?: number; video?: { file_id?: string } }; description?: string };
          if (!resp.ok || !resJson.ok) {
            throw new Error(`Telegram sendVideo failed: ${resJson.description || resp.status}`);
          }
          telegramMessageId = resJson.result?.message_id ?? null;
          telegramFileId = resJson.result?.video?.file_id || '';
          usedMode = 'telegram_native';
        }
      }
    }

    if (telegramMessageId === null && payload.thumbnailRelPath) {
      const thumbPath = this.storage.safeResolve('thumbnails', payload.thumbnailRelPath);
      if (fs.existsSync(thumbPath)) {
        const form = new FormData();
        form.append('chat_id', tg.mainChannelId);
        form.append('caption', caption);
        form.append('reply_markup', replyMarkup);
        form.append('photo', new Blob([fs.readFileSync(thumbPath)]), payload.thumbnailRelPath);
        const resp = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: 'POST', body: form });
        const resJson = (await resp.json()) as { ok: boolean; result?: { message_id?: number }; description?: string };
        if (resp.ok && resJson.ok) {
          telegramMessageId = resJson.result?.message_id ?? null;
          usedMode = 'link_card';
        }
      }
    }

    if (telegramMessageId === null) {
      const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: tg.mainChannelId,
          text: caption,
          reply_markup: JSON.parse(replyMarkup),
        }),
      });
      const resJson = (await resp.json()) as { ok: boolean; result?: { message_id?: number }; description?: string };
      if (!resp.ok || !resJson.ok) {
        throw new Error(`Telegram sendMessage failed: ${resJson.description || resp.status}`);
      }
      telegramMessageId = resJson.result?.message_id ?? null;
      usedMode = 'link_card';
    }

    const postId = crypto.randomUUID();
    this.db.db
      .prepare(
        `INSERT INTO telegram_posts (id, submission_id, monetized_link_id, video_id, channel_id, telegram_message_id, telegram_file_id, distribution_mode, caption_preview, publish_status, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PUBLISHED', ?)`
      )
      .run(
        postId,
        payload.submissionId,
        payload.monetizedLinkId,
        payload.videoId || null,
        tg.mainChannelId,
        telegramMessageId,
        telegramFileId,
        usedMode,
        caption,
        new Date().toISOString()
      );

    if (payload.submissionId) {
      this.db.db.prepare("UPDATE url_submissions SET status = 'COMPLETED' WHERE id = ?").run(payload.submissionId);
    }
    this.db.recordAudit('telegram', 'publish_main_channel', tg.mainChannelId, 'success', { telegramMessageId, usedMode });
    return { postId, telegramMessageId };
  }
}
