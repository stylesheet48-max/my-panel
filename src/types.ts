export type AdminRoute =
  | 'overview'
  | 'videos'
  | 'youtube'
  | 'telegram'
  | 'partners'
  | 'urls'
  | 'links'
  | 'earnings'
  | 'withdrawals'
  | 'providers'
  | 'monitoring'
  | 'jobs'
  | 'logs'
  | 'security'
  | 'general';

export interface PlatformSettingsSanitized {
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
    hasBotToken: boolean;
    privateGroupChatId: string;
    mainChannelId: string;
    distributionMode: 'hybrid' | 'telegram_native' | 'link_card';
    postTemplate: string;
    autoPublishEnabled: boolean;
  };
  youtube: {
    clientId: string;
    hasClientSecret: boolean;
    hasRefreshToken: boolean;
    redirectUri: string;
    chunkSizeMb: number;
  };
  storage: {
    lowStorageWarningPercent: number;
    autoCleanTempCache: boolean;
  };
}

export interface ToastNotice {
  id: string;
  kind: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}
