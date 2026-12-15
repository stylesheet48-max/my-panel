import React, { useEffect, useState } from 'react';
import { Link2, Play, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { formatTimestamp } from '../utils/format';
import { sound } from '../utils/sound';

interface UrlsPageProps {
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export const UrlsPage: React.FC<UrlsPageProps> = ({ onNotify }) => {
  const [submissions, setSubmissions] = useState<Awaited<ReturnType<typeof api.getUrls>>['submissions']>([]);
  const [url, setUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setSubmissions((await api.getUrls()).submissions);
    } catch (err) {
      onNotify('error', 'Failed to load URLs', err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleProcess = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.processUrl({ url, fallbackCaption: caption });
      sound.success();
      setUrl('');
      setCaption('');
      onNotify('success', `URL ${r.status}`, r.shortUrl || 'Check URL Processing table');
      await load();
    } catch (err) {
      sound.error();
      onNotify('error', 'Processing failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-gap)' }}>
      <form className="glass-card animate-enter" onSubmit={handleProcess} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Link2 size={18} color="#d97706" /> URL Processing Engine
          </h2>
          <button type="button" className="btn" onClick={() => void load()}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
          Supports YouTube, Facebook, Instagram, TikTok, Telegram, direct video URLs, and other websites with SSRF blocking, SHA-256 duplicate protection, and caption fallback.
        </div>
        <div className="grid-two">
          <input className="input" placeholder="https://..." value={url} onChange={(e) => setUrl(e.target.value)} required />
          <input className="input" placeholder="Partner fallback caption (optional)" value={caption} onChange={(e) => setCaption(e.target.value)} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Play size={14} /> {busy ? 'Processing…' : 'Process & Monetize URL'}
          </button>
        </div>
      </form>

      <div className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: '0.96rem' }}>Processed Submissions ({submissions.length})</h3>
        {submissions.map((s) => (
          <div key={s.id} className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{s.title || s.canonicalUrl}</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>
                Platform: <strong>{s.platform}</strong> • Partner: {s.partnerName} • Source: {s.metadataSource} • {formatTimestamp(s.createdAt)}
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>
                <code>{s.canonicalUrl}</code>
              </div>
            </div>
            <span className={`badge ${s.status === 'COMPLETED' || s.status === 'VALIDATED' ? 'badge-ok' : s.status === 'DUPLICATE_SKIPPED' ? 'badge-warn' : 'badge-err'}`}>
              {s.status}
            </span>
          </div>
        ))}
        {submissions.length === 0 && <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>No URL submissions processed yet.</div>}
      </div>
    </div>
  );
};
