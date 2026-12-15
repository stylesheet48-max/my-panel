import React, { useEffect, useState } from 'react';
import { Settings, Save, CheckCircle2, Sparkles, Youtube } from 'lucide-react';
import { api } from '../api/client';
import type { PlatformSettingsSanitized } from '../types';
import { ToggleSwitch } from '../components/ToggleSwitch';
import { sound } from '../utils/sound';

interface GeneralPageProps {
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
  onSettingsChanged: () => void;
}

const THEMES: Array<{ id: PlatformSettingsSanitized['appearance']['theme']; label: string }> = [
  { id: 'rose-prism', label: 'Rose Pink Prism' },
  { id: 'glacier-cyan', label: 'Glacier Cyan' },
  { id: 'aurora-teal', label: 'Aurora Teal' },
  { id: 'oceanic-sapphire', label: 'Oceanic Sapphire' },
  { id: 'prismatic-mist', label: 'Prismatic Mist' },
  { id: 'morning-prism', label: 'Morning Prism' },
];

const ACCENTS: Array<{ id: PlatformSettingsSanitized['appearance']['accent']; label: string; color: string }> = [
  { id: 'pink', label: 'Pink', color: '#ec4899' },
  { id: 'blue', label: 'Blue', color: '#2563eb' },
  { id: 'cyan', label: 'Cyan', color: '#06b6d4' },
  { id: 'teal', label: 'Teal', color: '#14b8a6' },
];

export const GeneralPage: React.FC<GeneralPageProps> = ({ onNotify, onSettingsChanged }) => {
  const [settingsRes, setSettingsRes] = useState<Awaited<ReturnType<typeof api.getSettings>> | null>(null);
  const [draft, setDraft] = useState<PlatformSettingsSanitized | null>(null);
  const [ytClientSecret, setYtClientSecret] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const res = await api.getSettings();
      setSettingsRes(res);
      setDraft(res.saved);
    } catch (err) {
      onNotify('error', 'Failed to load general settings', err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        general: draft.general,
        appearance: draft.appearance,
        storage: draft.storage,
        youtube: {
          ...draft.youtube,
          ...(ytClientSecret.trim() ? { clientSecret: ytClientSecret.trim() } : {}),
        },
      };
      const updated = await api.saveSettings(payload);
      setSettingsRes(updated);
      setDraft(updated.saved);
      setYtClientSecret('');
      sound.success();
      onNotify('success', 'Settings saved to disk (pending Apply)');
    } catch (err) {
      sound.error();
      onNotify('error', 'Save failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleApply = async () => {
    setBusy(true);
    try {
      const applied = await api.applySettings();
      setSettingsRes(applied);
      setDraft(applied.saved);
      sound.success();
      onNotify('success', 'Settings applied to live platform');
      onSettingsChanged();
    } catch (err) {
      sound.error();
      onNotify('error', 'Apply failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (!draft) {
    return <div className="glass-card animate-enter">Loading platform configuration…</div>;
  }

  return (
    <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-gap)' }}>
      {settingsRes?.hasPendingApply && (
        <div
          className="glass-card animate-enter"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            borderColor: 'var(--status-warn)',
          }}
        >
          <span style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--status-warn)' }}>
            Saved configuration differs from Applied live state. Click Apply to activate changes.
          </span>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void handleApply()}>
            <CheckCircle2 size={14} /> Apply Changes
          </button>
        </div>
      )}

      <div className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Settings size={18} color="#7c3aed" /> General &amp; Separate Ports (Termux Architecture)
        </h2>

        <div className="grid-metrics">
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Platform Name</label>
            <input
              className="input"
              value={draft.general.platformName}
              onChange={(e) => setDraft({ ...draft, general: { ...draft.general, platformName: e.target.value } })}
              required
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Frontend Port (Default 3000)</label>
            <input
              type="number"
              className="input"
              min={1024}
              max={65535}
              value={draft.general.frontendPort}
              onChange={(e) => setDraft({ ...draft, general: { ...draft.general, frontendPort: Number(e.target.value) || 3000 } })}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Backend Port (Default 4000)</label>
            <input
              type="number"
              className="input"
              min={1024}
              max={65535}
              value={draft.general.backendPort}
              onChange={(e) => setDraft({ ...draft, general: { ...draft.general, backendPort: Number(e.target.value) || 4000 } })}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Max Video Size (MB)</label>
            <input
              type="number"
              className="input"
              min={10}
              max={4096}
              value={draft.general.maxVideoSizeMb}
              onChange={(e) => setDraft({ ...draft, general: { ...draft.general, maxVideoSizeMb: Number(e.target.value) || 500 } })}
            />
          </div>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>
            Public Base URL (for stream / external watch fallback)
          </label>
          <input
            className="input"
            value={draft.general.publicBaseUrl}
            onChange={(e) => setDraft({ ...draft, general: { ...draft.general, publicBaseUrl: e.target.value } })}
            placeholder="http://127.0.0.1:4000"
          />
        </div>
      </div>

      <div className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 style={{ margin: 0, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={17} color="#ec4899" /> Aether Prism Appearance &amp; Glassmorphism
        </h3>

        <div className="grid-metrics">
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Color Mode</label>
            <select
              className="select"
              value={draft.appearance.colorMode}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  appearance: { ...draft.appearance, colorMode: e.target.value as PlatformSettingsSanitized['appearance']['colorMode'] },
                })
              }
            >
              <option value="light">Light Glassmorphism (Default)</option>
              <option value="dark">Dark Glass</option>
              <option value="system">System</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Ambient Theme</label>
            <select
              className="select"
              value={draft.appearance.theme}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  appearance: { ...draft.appearance, theme: e.target.value as PlatformSettingsSanitized['appearance']['theme'] },
                })
              }
            >
              {THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 6 }}>Accent Color</label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {ACCENTS.map((a) => (
              <button
                key={a.id}
                type="button"
                className={draft.appearance.accent === a.id ? 'btn btn-primary' : 'btn'}
                onClick={() => {
                  sound.tap();
                  setDraft({ ...draft, appearance: { ...draft.appearance, accent: a.id } });
                }}
              >
                <span style={{ width: 10, height: 10, borderRadius: 9999, background: a.color }} />
                {a.label}
              </button>
            ))}
          </div>
        </div>

        <ToggleSwitch
          label="Light Glassmorphism Surfaces"
          description="Enable frosted translucent panels and subtle ambient prism glow."
          checked={draft.appearance.glassmorphism}
          onChange={(v) => setDraft({ ...draft, appearance: { ...draft.appearance, glassmorphism: v } })}
        />
        <ToggleSwitch
          label="Compact Layout Density"
          description="Use tight spacing suited for mobile screens."
          checked={draft.appearance.compactLayout}
          onChange={(v) => setDraft({ ...draft, appearance: { ...draft.appearance, compactLayout: v } })}
        />
        <ToggleSwitch
          label="Ambient Motion & Animations"
          description="Animate gradient background blobs and panel transitions."
          checked={draft.appearance.animationsEnabled}
          onChange={(v) => setDraft({ ...draft, appearance: { ...draft.appearance, animationsEnabled: v } })}
        />
        <ToggleSwitch
          label="Tactile UI Sounds (Web Audio)"
          description="Subtle synthesized click, navigation, and confirmation sounds."
          checked={draft.appearance.uiSoundsEnabled}
          onChange={(v) => setDraft({ ...draft, appearance: { ...draft.appearance, uiSoundsEnabled: v } })}
        />
      </div>

      <div className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 style={{ margin: 0, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Youtube size={17} color="#dc2626" /> YouTube OAuth Client Credentials (Encrypted)
        </h3>
        <div className="grid-metrics">
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Google OAuth Client ID</label>
            <input
              className="input"
              value={draft.youtube.clientId}
              onChange={(e) => setDraft({ ...draft, youtube: { ...draft.youtube, clientId: e.target.value } })}
              placeholder="xxx.apps.googleusercontent.com"
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>
              Client Secret ({draft.youtube.hasClientSecret ? 'Stored Encrypted' : 'Not Set'})
            </label>
            <input
              type="password"
              className="input"
              value={ytClientSecret}
              onChange={(e) => setYtClientSecret(e.target.value)}
              placeholder={draft.youtube.hasClientSecret ? 'Leave empty to keep stored secret' : 'Enter Google OAuth Client Secret'}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>OAuth Redirect URI</label>
            <input
              className="input"
              value={draft.youtube.redirectUri}
              onChange={(e) => setDraft({ ...draft, youtube: { ...draft.youtube, redirectUri: e.target.value } })}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Upload Chunk Size (MB)</label>
            <input
              type="number"
              className="input"
              min={1}
              max={64}
              value={draft.youtube.chunkSizeMb}
              onChange={(e) => setDraft({ ...draft, youtube: { ...draft.youtube, chunkSizeMb: Number(e.target.value) || 8 } })}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="submit" className="btn" disabled={busy}>
            <Save size={14} /> Save Draft
          </button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void handleApply()}>
            <CheckCircle2 size={14} /> Apply Live
          </button>
        </div>
      </div>
    </form>
  );
};
