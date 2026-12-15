import { StorageManager } from './storage.ts';
import { SecretVault, RateLimiter } from './security.ts';
import { PanelDatabase } from './db.ts';
import { ConfigManager } from './config.ts';
import { PartnerService } from './partners.ts';
import { MonetizationService } from './monetization.ts';
import { UrlProcessorService } from './urlProcessor.ts';
import { YouTubeService } from './youtube.ts';
import { VideoService } from './videos.ts';
import { TelegramAutomationService } from './telegram.ts';
import { BackupService } from './backups.ts';

export interface PlatformContext {
  storage: StorageManager;
  vault: SecretVault;
  db: PanelDatabase;
  config: ConfigManager;
  partners: PartnerService;
  monetization: MonetizationService;
  urlProcessor: UrlProcessorService;
  youtube: YouTubeService;
  videos: VideoService;
  telegram: TelegramAutomationService;
  backups: BackupService;
  rateLimiter: RateLimiter;
  startedAtMs: number;
}

export function createPlatformContext(dataDir?: string): PlatformContext {
  const storage = new StorageManager(dataDir);
  const vault = new SecretVault(storage.safeResolve('configuration'));
  const db = new PanelDatabase(storage);
  const config = new ConfigManager(storage, db, vault);
  const partners = new PartnerService(db, storage);
  const monetization = new MonetizationService(db, storage, vault);
  const urlProcessor = new UrlProcessorService(db, storage);
  const youtube = new YouTubeService(db, storage, config);
  const videos = new VideoService(db, storage);
  const telegram = new TelegramAutomationService(db, storage, config, partners, urlProcessor, monetization);
  const backups = new BackupService(storage, db);
  const rateLimiter = new RateLimiter();

  return {
    storage,
    vault,
    db,
    config,
    partners,
    monetization,
    urlProcessor,
    youtube,
    videos,
    telegram,
    backups,
    rateLimiter,
    startedAtMs: Date.now(),
  };
}
