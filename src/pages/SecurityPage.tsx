import React, { useEffect, useState } from 'react';
import { Shield, Lock, DatabaseBackup, RotateCcw, Save, CheckCircle2, KeyRound } from 'lucide-react';
import { api } from '../api/client';
import type { PlatformSettingsSanitized } from '../types';
import { ToggleSwitch } from '../components/ToggleSwitch';
import { ConfirmModal } from '../components/ConfirmModal';
import { formatBytes, formatTimestamp } from '../utils/format';
import { sound } from '../utils/sound';

interface SecurityPageProps {
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
  onSettingsChanged: () => void;
}

export const SecurityPage: React.FC<SecurityPageProps> = ({ onNotify, onSettingsChanged }) => {
  const [authInfo, setAuthInfo] = useState<Awaited<ReturnType<typeof api.getAuthMe>> | null>(null);
  const [settingsRes, setSettingsRes] = useState<Awaited<ReturnType<typeof api.getSettings>> | null>(null);
  const [backups, setBackups] = useState<Awaited<ReturnType<typeof api.getSystemMetrics>>['backups']>([]);
  const [secDraft, setSecDraft] = useState<PlatformSettingsSanitized['security'] | null>(null);
  const [adminUsername, setAdminUsername] = useState('admin');
  const [adminPassword, setAdminPassword] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<{ id: string; filename: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [me, cfg, sys] = await Promise.all([api.getAuthMe(), api.getSettings(), api.getSystemMetrics()]);
      setAuthInfo(me);
      setSettingsRes(cfg);
      setSecDraft(cfg.saved.security);
      setBackups(sys.backups);
    } catch (err) {
      onNotify('error', 'Failed to load security settings', err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.setupAdmin(adminUsername, adminPassword);
      setAdminPassword('');
      sound.success();
      onNotify('success', 'Admin account created & session started');
      await load();
      onSettingsChanged();
    } catch (err) {
      sound.error();
      onNotify('error', 'Admin setup failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSecurity = async () => {
    if (!secDraft) return;
    setBusy(true);
    try {
      const updated = await api.saveSettings({ security: secDraft });
      setSettingsRes(updated);
      sound.success();
      onNotify('success', 'Security settings saved (pending Apply)');
    } catch (err) {
      sound.error();
      onNotify('error', 'Save failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleApplySettings = async () => {
    setBusy(true);
    try {
      const applied = await api.applySettings();
      setSettingsRes(applied);
      sound.success();
      onNotify('success', 'Security settings applied');
      onSettingsChanged();
    } catch (err) {
      sound.error();
      onNotify('error', 'Apply failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBackup = async () => {
    setBusy(true);
    try {
      await api.createBackup(['databases', 'configuration', 'metadata']);
      sound.success();
      onNotify('success', 'Verified backup created in panel-data/backups');
      await load();
    } catch (err) {
      sound.error();
      onNotify('error', 'Backup failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    setBusy(true);
    try {
      const res = await api.restoreBackup(restoreTarget.id, true);
      sound.success();
      onNotify('success', `Restored ${res.restoredFiles} files cleanly`);
      setRestoreTarget(null);
      await load();
      onSettingsChanged();
    } catch (err) {
      sound.error();
      onNotify('error', 'Restore failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-gap)' }}>
      {settingsRes?.hasPendingApply && (
        <div
          className="glass-card animate-enter"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            borderColor: 'var(--status-warn)',
          }}
        >
          <span style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--status-warn)' }}>
            Security settings have Saved changes awaiting Apply.
          </span>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void handleApplySettings()}>
            <CheckCircle2 size={14} /> Apply Saved Settings
          </button>
        </div>
      )}

      <div className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Shield size={18} color="#dc2626" /> Security Controls &amp; Auth Status
          </h2>
          {authInfo && (
            <span className={`badge ${authInfo.needsSetup ? 'badge-warn' : 'badge-ok'}`}>
              {authInfo.needsSetup ? 'No Admin User Created' : `Admin: ${authInfo.username || 'Active'}`}
            </span>
          )}
        </div>

        {authInfo?.needsSetup && (
          <form className="glass-subcard" onSubmit={handleSetupAdmin} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 6 }}>
              <KeyRound size={15} /> Create Local Admin Account (Optional on Localhost)
            </div>
            <div className="grid-metrics">
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, marginBottom: 4 }}>Admin Username</label>
                <input className="input" value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} minLength={3} required />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, marginBottom: 4 }}>Password (min 8 chars)</label>
                <input
                  type="password"
                  className="input"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  minLength={8}
                  required
                />
              </div>
            </div>
            <div>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <Lock size={14} /> Create Admin Account
              </button>
            </div>
          </form>
        )}

        {secDraft && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <ToggleSwitch
              label="Require Login Even on Localhost"
              description="When ON (and an Admin user exists), localhost requests also require a signed session cookie."
              checked={secDraft.requireAuthOnLocalhost}
              onChange={(v) => setSecDraft({ ...secDraft, requireAuthOnLocalhost: v })}
            />
            <ToggleSwitch
              label="Strict SSRF Protection"
              description="Block private RFC1918, loopback, link-local, and DNS-resolved internal IP addresses during URL extraction."
              checked={secDraft.strictSsrfProtection}
              onChange={(v) => setSecDraft({ ...secDraft, strictSsrfProtection: v })}
            />
            <ToggleSwitch
              label="Mask Secrets in Activity Logs"
              description="Redact Bearer tokens, bot tokens, and API query keys before writing SQLite audit rows."
              checked={secDraft.maskSecretsInLogs}
              onChange={(v) => setSecDraft({ ...secDraft, maskSecretsInLogs: v })}
            />
            <div style={{ maxWidth: 260 }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Session TTL (Hours)</label>
              <input
                type="number"
                className="input"
                min={1}
                max={720}
                value={secDraft.sessionTtlHours}
                onChange={(e) => setSecDraft({ ...secDraft, sessionTtlHours: Math.max(1, Number(e.target.value) || 24) })}
              />
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn" disabled={busy} onClick={() => void handleSaveSecurity()}>
                <Save size={14} /> Save Draft
              </button>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void handleApplySettings()}>
                <CheckCircle2 size={14} /> Apply
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <DatabaseBackup size={17} color="#0284c7" /> Encrypted/Verified Backup &amp; Restore
            </h3>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              Backups snapshot SQLite database, encrypted configs, and metadata into <code>panel-data/backups</code>.
            </div>
          </div>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void handleCreateBackup()}>
            <DatabaseBackup size={14} /> Create Backup Now
          </button>
        </div>

        {backups.length === 0 ? (
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.84rem' }}>No backups created yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {backups.map((b) => (
              <div
                key={b.id}
                className="glass-subcard"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{b.filename}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                    {formatBytes(b.sizeBytes)} • Scopes: {b.scopes.join(', ')} • {formatTimestamp(b.createdAt)}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={busy}
                  onClick={() => setRestoreTarget({ id: b.id, filename: b.filename })}
                >
                  <RotateCcw size={13} /> Restore
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(restoreTarget)}
        title="Restore Verified Backup?"
        description={`Restoring "${restoreTarget?.filename || ''}" will replace current configuration and database metadata with the backup snapshot.`}
        confirmLabel="Restore Backup"
        danger
        onConfirm={() => void handleConfirmRestore()}
        onCancel={() => setRestoreTarget(null)}
      />
    </div>
  );
};
