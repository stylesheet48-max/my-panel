import React, { useEffect, useState } from 'react';
import { Send, RefreshCw, Save, Activity, Play } from 'lucide-react';
import { api } from '../api/client';
import { formatTimestamp } from '../utils/format';
import { sound } from '../utils/sound';
import { ToggleSwitch } from '../components/ToggleSwitch';

interface TelegramPageProps {
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export const TelegramPage: React.FC<TelegramPageProps> = ({ onNotify }) => {
  const [status, setStatus] = useState<Awaited<ReturnType<typeof api.getTelegramStatus>> | null>(null);
  const [botToken, setBotToken] = useState('');
  const [privateGroupChatId, setPrivateGroupChatId] = useState('');
  const [mainChannelId, setMainChannelId] = useState('');
  const [distributionMode, setDistributionMode] = useState<'hybrid' | 'telegram_native' | 'link_card'>('hybrid');
  const [postTemplate, setPostTemplate] = useState('');
  const [diagMsg, setDiagMsg] = useState<string | null>(null);

  const load = async () => {
    try {
      const s = await api.getTelegramStatus();
      setStatus(s);
      setPrivateGroupChatId(s.privateGroupChatId);
      setMainChannelId(s.mainChannelId);
      setDistributionMode(s.distributionMode);
      setPostTemplate(s.postTemplate);
    } catch (err) {
      onNotify('error', 'Failed to load Telegram status', err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.saveTelegramConfig({
        ...(botToken.trim() ? { botToken: botToken.trim() } : {}),
        privateGroupChatId: privateGroupChatId.trim(),
        mainChannelId: mainChannelId.trim(),
        distributionMode,
        postTemplate,
      });
      setBotToken('');
      sound.success();
      onNotify('success', 'Telegram settings saved (encrypted)');
      await load();
    } catch (err) {
      sound.error();
      onNotify('error', 'Save failed', err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-gap)' }}>
      <div className="glass-card animate-enter" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Send size={18} color="#0284c7" /> Telegram Manager (Private Group → Main Channel)
          </h2>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>
            Auto-Publish: <strong>{status?.autoPublishEnabled ? 'ON (Confirmed)' : 'OFF'}</strong> • Bot Token:{' '}
            {status?.hasBotToken ? 'Encrypted & Stored' : 'Not Configured'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn"
            onClick={async () => {
              try {
                const r = await api.testTelegram();
                setDiagMsg(`${r.botUsername} • ${r.mainChannelNote}`);
                sound.success();
              } catch (err) {
                sound.error();
                setDiagMsg(err instanceof Error ? err.message : String(err));
              }
            }}
          >
            <Activity size={14} /> Verify Bot &amp; Channel
          </button>
          <button
            type="button"
            className="btn"
            onClick={async () => {
              try {
                const r = await api.pollTelegramOnce();
                sound.tap();
                onNotify('info', 'Polled Private Group', `Queued ${r.processed}, Rejected ${r.rejected}`);
                await load();
              } catch (err) {
                onNotify('error', 'Poll failed', err instanceof Error ? err.message : String(err));
              }
            }}
          >
            <Play size={14} /> Poll Once
          </button>
          <button type="button" className="btn" onClick={() => void load()}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {diagMsg && <div className="glass-card animate-enter">{diagMsg}</div>}

      <form className="glass-card animate-enter" onSubmit={saveConfig} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="grid-metrics">
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Bot Token (Encrypted)</label>
            <input className="input" type="password" placeholder={status?.hasBotToken ? 'Leave blank to keep stored token' : '123456789:AAH...'} value={botToken} onChange={(e) => setBotToken(e.target.value)} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Private Partner Group ID</label>
            <input className="input" placeholder="-1001234567890" value={privateGroupChatId} onChange={(e) => setPrivateGroupChatId(e.target.value)} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Public Main Channel ID</label>
            <input className="input" placeholder="@mainchannel or -100..." value={mainChannelId} onChange={(e) => setMainChannelId(e.target.value)} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Public Video Distribution Mode</label>
            <select className="select" value={distributionMode} onChange={(e) => setDistributionMode(e.target.value as any)}>
              <option value="hybrid">Hybrid (Native ≤50MB + Link Card)</option>
              <option value="telegram_native">Telegram Native Video Only (≤50MB)</option>
              <option value="link_card">Thumbnail + Monetized Link Card</option>
            </select>
          </div>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Main Channel Post Template</label>
          <textarea className="textarea" rows={3} value={postTemplate} onChange={(e) => setPostTemplate(e.target.value)} />
        </div>

        <ToggleSwitch
          label="Enable Background Group Polling"
          description="ON: Worker automatically ingests whitelisted 4-partner URLs from the Private Partner Group."
          checked={Boolean(status?.pollingEnabled)}
          onChange={async (v) => {
            await api.saveTelegramConfig({ pollingEnabled: v });
            await load();
          }}
        />

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary">
            <Save size={14} /> Save Telegram Configuration
          </button>
        </div>
      </form>

      <div className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: '0.96rem' }}>Published Main Channel Posts ({status?.posts.length || 0})</h3>
        {status?.posts.map((p) => (
          <div key={p.id} className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <strong>{p.title || 'Main Channel Post'}</strong> • <code>{p.shortUrl}</code>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                Channel: {p.channelId} • Mode: {p.distributionMode} • Msg ID: {p.telegramMessageId ?? '—'} • {formatTimestamp(p.publishedAt)}
              </div>
            </div>
            <span className={`badge ${p.publishStatus === 'PUBLISHED' ? 'badge-ok' : 'badge-err'}`}>{p.publishStatus}</span>
          </div>
        ))}
        {(!status || status.posts.length === 0) && <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>No Main Channel posts published yet.</div>}
      </div>
    </div>
  );
};
