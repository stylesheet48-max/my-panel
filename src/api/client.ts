import type { PlatformSettingsSanitized } from '../types';

export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  const override = window.localStorage?.getItem('mypanel_api_base');
  if (override) return override.replace(/\/+$/, '');
  const isCapacitorShell =
    Boolean((window as unknown as { Capacitor?: unknown }).Capacitor) ||
    window.location.protocol === 'capacitor:' ||
    (window.location.hostname === 'localhost' && window.location.port === '');
  return isCapacitorShell ? 'http://127.0.0.1:4000' : '';
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const isFormData = init?.body instanceof FormData;
  const targetUrl = url.startsWith('/api/') ? `${getApiBaseUrl()}${url}` : url;
  const res = await fetch(targetUrl, {
    credentials: 'include',
    headers: isFormData ? init?.headers : { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getAuthMe: () => request<{ needsSetup: boolean; authRequired: boolean; authenticated: boolean; username: string | null }>('/api/auth/me'),
  setupAdmin: (username: string, password: string) =>
    request('/api/auth/setup', { method: 'POST', body: JSON.stringify({ username, password }) }),
  login: (username: string, password: string) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  logout: () => request('/api/auth/logout', { method: 'POST', body: '{}' }),

  getOverview: () =>
    request<{
      metrics: {
        appUptimeMs: number;
        systemUptimeSec: number;
        platform: string;
        arch: string;
        nodeVersion: string;
        cpu: { value: number | null; availability: 'available' | 'unavailable'; note?: string };
        ram: { totalBytes: number; freeBytes: number; usedBytes: number; usedPercent: number; processRssBytes: number };
        storage: { filesystem: { totalBytes: number; freeBytes: number; usedBytes: number } | null; categories: Record<string, number>; totalAppBytes: number };
      };
      earnings: {
        centralAccountProvider: string;
        statsApiSupported: boolean;
        combinedBalanceUsd: number | null;
        combinedRevenueUsd: number | null;
        totalRawClicks: number | null;
        totalValidMonetizedViews: number | null;
        totalMonetizedLinks: number;
        totalPaidWithdrawalsUsd: number;
        availabilityMessage: string;
      };
      counts: {
        videos: number;
        youtubePrivateUploads: number;
        activePartners: number;
        maxPartners: number;
        urlSubmissions: number;
        publishedTelegramPosts: number;
        jobs: Record<string, number>;
      };
      health: { youtubeConnected: boolean; telegramConfigured: boolean; pollingEnabled: boolean };
    }>('/api/overview'),

  getVideos: () =>
    request<{
      videos: Array<{
        id: string;
        title: string;
        description: string;
        mimeType: string;
        sizeBytes: number;
        durationSec: number | null;
        sha256: string;
        createdAt: string;
      }>;
    }>('/api/videos'),
  uploadVideo: (formData: FormData) => request('/api/videos', { method: 'POST', body: formData }),
  deleteVideo: (id: string, confirmed: boolean) =>
    request(`/api/videos/${encodeURIComponent(id)}`, { method: 'DELETE', body: JSON.stringify({ confirmed }) }),

  getYouTubeStatus: () =>
    request<{
      auth: { hasClientId: boolean; hasClientSecret: boolean; connected: boolean; redirectUri: string; chunkSizeMb: number; enforcedPrivacy: 'private' };
      uploads: Array<{
        id: string;
        videoId: string;
        youtubeVideoId: string;
        title: string;
        privacyStatus: 'private';
        privacyVerified: boolean;
        uploadStatus: string;
        processingStatus: string;
        bytesUploaded: number;
        totalBytes: number;
        errorMessage: string;
        createdAt: string;
      }>;
    }>('/api/youtube/status'),
  getYouTubeAuthUrl: () => request<{ authUrl: string }>('/api/youtube/auth-url'),
  exchangeYouTubeCode: (code: string) => request('/api/youtube/exchange', { method: 'POST', body: JSON.stringify({ code }) }),
  queueYouTubePrivateUpload: (body: { videoId: string; title?: string; description?: string }) =>
    request('/api/youtube/upload', { method: 'POST', body: JSON.stringify(body) }),
  disconnectYouTube: (confirmed: boolean) =>
    request('/api/youtube/disconnect', { method: 'POST', body: JSON.stringify({ confirmed }) }),

  getTelegramStatus: () =>
    request<{
      hasBotToken: boolean;
      pollingEnabled: boolean;
      privateGroupChatId: string;
      mainChannelId: string;
      distributionMode: 'hybrid' | 'telegram_native' | 'link_card';
      postTemplate: string;
      autoPublishEnabled: boolean;
      lastOffset: number;
      posts: Array<{
        id: string;
        channelId: string;
        telegramMessageId: number | null;
        distributionMode: string;
        shortUrl: string;
        platform: string;
        title: string;
        captionPreview: string;
        publishStatus: string;
        errorMessage: string;
        publishedAt: string;
      }>;
    }>('/api/telegram/status'),
  saveTelegramConfig: (body: Record<string, unknown>) =>
    request('/api/telegram/config', { method: 'POST', body: JSON.stringify(body) }),
  testTelegram: () =>
    request<{ ok: boolean; botUsername: string; mainChannelOk: boolean; mainChannelNote: string }>('/api/telegram/test', {
      method: 'POST',
      body: '{}',
    }),
  pollTelegramOnce: () => request<{ processed: number; rejected: number }>('/api/telegram/poll-once', { method: 'POST', body: '{}' }),

  getPartners: () =>
    request<{
      partners: Array<{
        id: string;
        telegramUserId: number;
        telegramUsername: string;
        displayName: string;
        status: 'active' | 'inactive';
        submissionCount: number;
        createdAt: string;
      }>;
      activeCount: number;
      maxActive: number;
    }>('/api/partners'),
  addPartner: (body: { telegramUserId: number; telegramUsername?: string; displayName: string }) =>
    request('/api/partners', { method: 'POST', body: JSON.stringify(body) }),
  updatePartner: (id: string, body: Record<string, unknown>) =>
    request(`/api/partners/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deletePartner: (id: string, confirmed: boolean) =>
    request(`/api/partners/${encodeURIComponent(id)}`, { method: 'DELETE', body: JSON.stringify({ confirmed }) }),

  getUrls: () =>
    request<{
      submissions: Array<{
        id: string;
        partnerName: string;
        rawUrl: string;
        canonicalUrl: string;
        platform: string;
        title: string;
        metadataSource: string;
        status: string;
        errorMessage: string;
        createdAt: string;
      }>;
    }>('/api/urls'),
  processUrl: (body: { url: string; fallbackCaption?: string; partnerId?: string | null; videoId?: string | null }) =>
    request<{ status: string; shortUrl?: string }>('/api/urls/process', { method: 'POST', body: JSON.stringify(body) }),

  getLinks: (q = '') =>
    request<{
      links: Array<{
        id: string;
        providerName: string;
        targetUrl: string;
        shortUrl: string;
        isDryRun: boolean;
        status: string;
        rawClicks: number | null;
        validMonetizedViews: number | null;
        reportedRevenueUsd: number | null;
        createdAt: string;
      }>;
    }>(`/api/links?q=${encodeURIComponent(q)}`),
  toggleLinkStatus: (id: string, status: 'ACTIVE' | 'DISABLED') =>
    request(`/api/links/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  getWithdrawals: () =>
    request<{
      withdrawals: Array<{
        id: string;
        amount: number;
        currency: string;
        payoutMethod: string;
        upiIdMasked: string;
        externalRef: string;
        notes: string;
        status: 'PENDING' | 'PROCESSING' | 'PAID' | 'REJECTED';
        requestedAt: string;
      }>;
    }>('/api/withdrawals'),
  createWithdrawal: (body: { amount: number; upiId?: string; payoutMethod: string; notes?: string }) =>
    request('/api/withdrawals', { method: 'POST', body: JSON.stringify(body) }),
  updateWithdrawal: (id: string, status: string, externalRef?: string) =>
    request(`/api/withdrawals/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ status, externalRef }) }),

  getProviders: () =>
    request<{
      providers: Array<{
        id: string;
        name: string;
        providerType: 'shrtfly_candidate' | 'custom_rest';
        baseUrl: string;
        authMode: 'query_api' | 'bearer_header' | 'x_api_key';
        hasApiKey: boolean;
        maskedApiKey: string;
        config: Record<string, unknown>;
        isActive: boolean;
        dryRunMode: boolean;
        rateLimitRpm: number;
        lastVerifiedAt: string;
      }>;
    }>('/api/providers'),
  saveProvider: (body: Record<string, unknown>) => request('/api/providers', { method: 'POST', body: JSON.stringify(body) }),
  testProvider: (id: string) =>
    request<{ ok: boolean; latencyMs: number; sampleShortUrl?: string; message: string }>(
      `/api/providers/${encodeURIComponent(id)}/test`,
      { method: 'POST', body: '{}' }
    ),

  getSystemMetrics: () =>
    request<{
      metrics: Awaited<ReturnType<typeof api.getOverview>>['metrics'];
      backups: Array<{ id: string; filename: string; scopes: string[]; sizeBytes: number; verified: boolean; createdAt: string }>;
    }>('/api/system/metrics'),
  createBackup: (scopes: string[]) => request('/api/system/backup', { method: 'POST', body: JSON.stringify({ scopes }) }),
  restoreBackup: (id: string, confirmed: boolean) =>
    request<{ restoredFiles: number }>('/api/system/restore', { method: 'POST', body: JSON.stringify({ id, confirmed }) }),

  getJobs: (state = '') =>
    request<{
      jobs: Array<{
        id: string;
        job_type: string;
        state: string;
        attempts: number;
        max_attempts: number;
        progress_percent: number;
        error_message: string;
        updated_at: string;
      }>;
    }>(`/api/jobs?state=${encodeURIComponent(state)}`),
  retryJob: (id: string) => request(`/api/jobs/${encodeURIComponent(id)}/retry`, { method: 'POST', body: '{}' }),
  cancelJob: (id: string) => request(`/api/jobs/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: '{}' }),

  getLogs: (cat = '', sev = '') =>
    request<{
      logs: Array<{
        id: number;
        category: string;
        severity: string;
        actor_type: string;
        action: string;
        target: string;
        outcome: string;
        created_at: string;
      }>;
    }>(`/api/logs?category=${encodeURIComponent(cat)}&severity=${encodeURIComponent(sev)}`),

  getSettings: () =>
    request<{ saved: PlatformSettingsSanitized; applied: PlatformSettingsSanitized; hasPendingApply: boolean }>('/api/settings'),
  saveSettings: (patch: Record<string, unknown>) =>
    request<{ saved: PlatformSettingsSanitized; applied: PlatformSettingsSanitized; hasPendingApply: boolean }>('/api/settings/save', {
      method: 'POST',
      body: JSON.stringify(patch),
    }),
  applySettings: () =>
    request<{ saved: PlatformSettingsSanitized; applied: PlatformSettingsSanitized; hasPendingApply: boolean }>('/api/settings/apply', {
      method: 'POST',
      body: '{}',
    }),
};
