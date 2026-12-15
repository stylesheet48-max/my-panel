import crypto from 'node:crypto';
import type { PanelDatabase } from './db.ts';
import type { StorageManager } from './storage.ts';

export const MAX_ACTIVE_PARTNERS = 4;

export interface PartnerRecord {
  id: string;
  telegramUserId: number;
  telegramUsername: string;
  displayName: string;
  status: 'active' | 'inactive';
  submissionCount: number;
  createdAt: string;
  updatedAt: string;
}

export class PartnerService {
  private readonly db: PanelDatabase;
  private readonly storage: StorageManager;

  constructor(db: PanelDatabase, storage: StorageManager) {
    this.db = db;
    this.storage = storage;
  }

  public listPartners(): PartnerRecord[] {
    const rows = this.db.db.prepare('SELECT * FROM partners ORDER BY created_at ASC').all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      telegramUserId: Number(r.telegram_user_id),
      telegramUsername: String(r.telegram_username || ''),
      displayName: String(r.display_name),
      status: String(r.status) as 'active' | 'inactive',
      submissionCount: Number(r.submission_count || 0),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  public activeCount(): number {
    const row = this.db.db.prepare("SELECT COUNT(*) as cnt FROM partners WHERE status = 'active'").get() as { cnt: number };
    return Number(row.cnt || 0);
  }

  public addPartner(input: { telegramUserId: number; telegramUsername?: string; displayName: string }): PartnerRecord {
    const uid = Number(input.telegramUserId);
    if (!Number.isSafeInteger(uid) || uid <= 0) {
      throw new Error('ERR_VALIDATION: telegramUserId must be a positive integer Telegram user ID');
    }
    const name = (input.displayName || '').trim();
    if (!name || name.length > 48) {
      throw new Error('ERR_VALIDATION: displayName must be 1–48 characters');
    }

    if (this.activeCount() >= MAX_ACTIVE_PARTNERS) {
      throw new Error(`ERR_PARTNER_LIMIT_REACHED: Maximum ${MAX_ACTIVE_PARTNERS} active partners allowed. Deactivate or remove one first.`);
    }

    const dup = this.db.db.prepare('SELECT id FROM partners WHERE telegram_user_id = ?').get(uid);
    if (dup) throw new Error(`ERR_VALIDATION: Telegram user ID ${uid} is already registered`);

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const username = (input.telegramUsername || '').replace(/^@/, '').trim();
    this.db.db
      .prepare(
        `INSERT INTO partners (id, telegram_user_id, telegram_username, display_name, status, submission_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'active', 0, ?, ?)`
      )
      .run(id, uid, username, name, now, now);

    this.db.recordAudit('partners', 'create', `${name} (${uid})`, 'success');
    this.storage.appendLog('telegram', 'INFO', `Added authorized partner ${name} (tg_id=${uid})`);
    return this.listPartners().find((p) => p.id === id)!;
  }

  public updatePartner(id: string, patch: { displayName?: string; telegramUsername?: string; status?: 'active' | 'inactive' }): PartnerRecord {
    const current = this.listPartners().find((p) => p.id === id);
    if (!current) throw new Error('ERR_NOT_FOUND: Partner not found');

    const nextStatus = patch.status ?? current.status;
    if (current.status !== 'active' && nextStatus === 'active' && this.activeCount() >= MAX_ACTIVE_PARTNERS) {
      throw new Error(`ERR_PARTNER_LIMIT_REACHED: Maximum ${MAX_ACTIVE_PARTNERS} active partners allowed`);
    }

    const nextName = patch.displayName !== undefined ? patch.displayName.trim() : current.displayName;
    if (!nextName) throw new Error('ERR_VALIDATION: displayName cannot be empty');
    const nextUsername = patch.telegramUsername !== undefined ? patch.telegramUsername.replace(/^@/, '').trim() : current.telegramUsername;

    this.db.db
      .prepare('UPDATE partners SET display_name = ?, telegram_username = ?, status = ?, updated_at = ? WHERE id = ?')
      .run(nextName, nextUsername, nextStatus, new Date().toISOString(), id);

    this.db.recordAudit('partners', 'update', `${nextName} (${current.telegramUserId})`, 'success', { status: nextStatus });
    return this.listPartners().find((p) => p.id === id)!;
  }

  public removePartner(id: string, confirmed: boolean): { deletedId: string } {
    if (!confirmed) throw new Error('ERR_VALIDATION: Partner removal requires explicit confirmation');
    const current = this.listPartners().find((p) => p.id === id);
    if (!current) throw new Error('ERR_NOT_FOUND: Partner not found');

    this.db.db.prepare('DELETE FROM partners WHERE id = ?').run(id);
    this.db.recordAudit('partners', 'delete', `${current.displayName} (${current.telegramUserId})`, 'success');
    this.storage.appendLog('telegram', 'WARN', `Removed partner ${current.displayName} (${current.telegramUserId})`);
    return { deletedId: id };
  }

  public findActiveByTelegramUserId(tgUserId: number): PartnerRecord | null {
    const row = this.db.db
      .prepare("SELECT * FROM partners WHERE telegram_user_id = ? AND status = 'active'")
      .get(tgUserId) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      telegramUserId: Number(row.telegram_user_id),
      telegramUsername: String(row.telegram_username || ''),
      displayName: String(row.display_name),
      status: 'active',
      submissionCount: Number(row.submission_count || 0),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }
}
