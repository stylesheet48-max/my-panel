import fs from 'node:fs';
import type { StorageManager } from './storage.ts';
import type { PanelDatabase } from './db.ts';
import type { SecretVault } from './security.ts';

export type DistributionMode = 'hybrid' | 'telegram_native' | 'link_card';

export interface PlatformSettings {
  general: {
    platformName: string;
    frontendPort: number;
    backendPort: number;
    publicBaseUrl: string;
    maxVideoSizeMb: number;
    confirmDestructiveActions: boolean;
  };
  appearance: {
    colorMode: 'light' | 'dark' | 'system';
    theme: 'rose-prism' | 'glacier-cyan' | 'aurora-teal' | 'oceanic-sapphire' | 'prismatic-mist' | 'morning-prism';
    accent: 'pink' | 'blue' | 'cyan' | 'teal';
    glassmorphism: boolean;
    compactLayout: boolean;
    animationsEnabled: boolean;
    uiSoundsEnabled: boolean;
  };
  security: {
    requireAuthOnLocalhost: boolean;
    strictSsrfProtection: boolean;
    maskSecretsInLogs: boolean;
    sessionTtlHours: number;
  };
  telegram: {
    pollingEnabled: boolean;
    botTokenEnc: string;
    privateGroupChatId: string;
    mainChannelId: string;
    distributionMode: DistributionMode;
    postTemplate: string;
    lastOffset: number;
    autoPublishEnabled: boolean;
  };
  youtube: {
    clientId: string;
    clientSecretEnc: string;
    redirectUri: string;
    refreshTokenEnc: string;
    accessTokenEnc: string;
    tokenExpiresAt: string;
    chunkSizeMb: number;
  };
  storage: {
    lowStorageWarningPercent: number;
    autoCleanTempCache: boolean;
  };
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  general: {
    platformName: 'MY PANEL',
    frontendPort: Number(process.env.FRONTEND_PORT || 3000),
    backendPort: Number(process.env.BACKEND_PORT || 4000),
    publicBaseUrl: '',
    maxVideoSizeMb: 500,
    confirmDestructiveActions: true,
  },
  appearance: {
    colorMode: 'light',
    theme: 'rose-prism',
    accent: 'pink',
    glassmorphism: true,
    compactLayout: false,
    animationsEnabled: true,
    uiSoundsEnabled: true,
  },
  security: {
    requireAuthOnLocalhost: false,
    strictSsrfProtection: true,
    maskSecretsInLogs: true,
    sessionTtlHours: 24,
  },
  telegram: {
    pollingEnabled: false,
    botTokenEnc: '',
    privateGroupChatId: '',
    mainChannelId: '',
    distributionMode: 'hybrid',
    postTemplate: '🎬 {title}\n\n{description}\n\n🔗 Watch Now: {short_link}',
    lastOffset: 0,
    autoPublishEnabled: true, // Confirmed OD-02
  },
  youtube: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecretEnc: '',
    redirectUri: process.env.GOOGLE_REDIRECT_URI || 'http://127.0.0.1:3000/api/youtube/callback',
    refreshTokenEnc: '',
    accessTokenEnc: '',
    tokenExpiresAt: '',
    chunkSizeMb: 2,
  },
  storage: {
    lowStorageWarningPercent: 10,
    autoCleanTempCache: true,
  },
};

function deepMerge<T extends Record<string, any>>(target: T, source: Record<string, any>): T {
  const out: Record<string, any> = { ...target };
  for (const key of Object.keys(source)) {
    const val = source[key];
    if (val && typeof val === 'object' && !Array.isArray(val) && out[key] && typeof out[key] === 'object') {
      out[key] = deepMerge({ ...out[key] }, val);
    } else if (val !== undefined) {
      out[key] = val;
    }
  }
  return out as T;
}

export class ConfigManager {
  private readonly savedPath: string;
  private readonly appliedPath: string;
  private saved: PlatformSettings;
  private applied: PlatformSettings;
  private readonly storage: StorageManager;
  private readonly db: PanelDatabase;
  public readonly vault: SecretVault;

  constructor(storage: StorageManager, db: PanelDatabase, vault: SecretVault) {
    this.storage = storage;
    this.db = db;
    this.vault = vault;
    this.savedPath = storage.safeResolve('configuration', 'platform.saved.json');
    this.appliedPath = storage.safeResolve('configuration', 'platform.applied.json');
    this.saved = this.loadOrInit(this.savedPath);
    this.applied = this.loadOrInit(this.appliedPath);

    // Bootstrap GOOGLE_CLIENT_SECRET from env if configured and absent
    if (process.env.GOOGLE_CLIENT_SECRET && !this.applied.youtube.clientSecretEnc) {
      const enc = this.vault.encrypt(process.env.GOOGLE_CLIENT_SECRET);
      this.saved.youtube.clientSecretEnc = enc;
      this.applied.youtube.clientSecretEnc = enc;
      this.storage.atomicWriteJson(this.savedPath, this.saved);
      this.storage.atomicWriteJson(this.appliedPath, this.applied);
    }
  }

  private loadOrInit(filePath: string): PlatformSettings {
    if (!fs.existsSync(filePath)) {
      const initial = structuredClone(DEFAULT_PLATFORM_SETTINGS);
      this.storage.atomicWriteJson(filePath, initial);
      return initial;
    }
    const read = this.storage.readJsonSafe<Record<string, unknown>>(filePath);
    if (!read.ok) {
      const fallback = structuredClone(DEFAULT_PLATFORM_SETTINGS);
      this.storage.atomicWriteJson(filePath, fallback);
      return fallback;
    }
    return deepMerge(structuredClone(DEFAULT_PLATFORM_SETTINGS), read.data);
  }

  public getRawState() {
    return {
      saved: this.saved,
      applied: this.applied,
      hasPendingApply: JSON.stringify(this.saved) !== JSON.stringify(this.applied),
    };
  }

  public getSanitizedState() {
    const sanitize = (s: PlatformSettings) => ({
      ...s,
      telegram: {
        ...s.telegram,
        botTokenEnc: s.telegram.botTokenEnc ? '******** (encrypted)' : '',
        hasBotToken: Boolean(s.telegram.botTokenEnc),
      },
      youtube: {
        ...s.youtube,
        clientSecretEnc: s.youtube.clientSecretEnc ? '******** (encrypted)' : '',
        refreshTokenEnc: s.youtube.refreshTokenEnc ? '******** (encrypted)' : '',
        accessTokenEnc: s.youtube.accessTokenEnc ? '******** (encrypted)' : '',
        hasClientSecret: Boolean(s.youtube.clientSecretEnc),
        hasRefreshToken: Boolean(s.youtube.refreshTokenEnc),
      },
    });
    return {
      saved: sanitize(this.saved),
      applied: sanitize(this.applied),
      hasPendingApply: JSON.stringify(this.saved) !== JSON.stringify(this.applied),
    };
  }

  public validate(candidate: PlatformSettings): string | null {
    if (!candidate.general.platformName.trim() || candidate.general.platformName.length > 48) {
      return 'Platform name must be 1–48 characters';
    }
    for (const [label, port] of [
      ['Frontend port', candidate.general.frontendPort],
      ['Backend port', candidate.general.backendPort],
    ] as const) {
      if (!Number.isInteger(port) || port < 1024 || port > 65535) {
        return `${label} must be between 1024 and 65535`;
      }
    }
    if (candidate.general.frontendPort === candidate.general.backendPort) {
      return 'Frontend port and Backend port must be different';
    }
    if (candidate.general.publicBaseUrl) {
      try {
        const u = new URL(candidate.general.publicBaseUrl);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return 'Public Base URL must be HTTP or HTTPS';
      } catch {
        return 'Invalid Public Base URL';
      }
    }
    // Mandatory baseline security rules cannot be disabled
    candidate.security.strictSsrfProtection = true;
    candidate.security.maskSecretsInLogs = true;
    return null;
  }

  public savePatch(patch: Record<string, any>, applyNow = false) {
    const candidate = deepMerge(structuredClone(this.saved), patch);
    const err = this.validate(candidate);
    if (err) return { ok: false as const, error: err };

    this.saved = candidate;
    this.storage.atomicWriteJson(this.savedPath, this.saved);
    this.db.recordAudit('settings', 'save', 'platform_settings', 'success');
    if (applyNow) {
      this.applied = structuredClone(this.saved);
      this.storage.atomicWriteJson(this.appliedPath, this.applied);
      this.db.recordAudit('settings', 'apply', 'platform_settings', 'success');
    }
    return { ok: true as const, state: this.getSanitizedState() };
  }

  public applySaved() {
    this.applied = structuredClone(this.saved);
    this.storage.atomicWriteJson(this.appliedPath, this.applied);
    this.db.recordAudit('settings', 'apply', 'platform_settings', 'success');
    return this.getSanitizedState();
  }
}
