import React, { useEffect, useState } from 'react';
import { Sparkles, Copy, RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import { formatTimestamp } from '../utils/format';
import { sound } from '../utils/sound';

interface LinksPageProps {
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export const LinksPage: React.FC<LinksPageProps> = ({ onNotify }) => {
  const [links, setLinks] = useState<Awaited<ReturnType<typeof api.getLinks>>['links']>([]);
  const [query, setQuery] = useState('');

  const load = async (q = query) => {
    try {
      setLinks((await api.getLinks(q)).links);
    } catch (err) {
      onNotify('error', 'Failed to load links', err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void load('');
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-gap)' }}>
      <div className="glass-card animate-enter" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={18} color="#db2777" /> Monetized Links ({links.length})
        </h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            className="input"
            style={{ width: 200 }}
            placeholder="Search links…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              void load(e.target.value);
            }}
          />
          <button type="button" className="btn" onClick={() => void load(query)}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      <div className="grid-two">
        {links.map((l) => (
          <div key={l.id} className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <strong style={{ overflowWrap: 'anywhere' }}>{l.shortUrl}</strong>
              <div style={{ display: 'flex', gap: 4 }}>
                {l.isDryRun && <span className="badge badge-warn">Dry-Run</span>}
                <span className={`badge ${l.status === 'ACTIVE' ? 'badge-ok' : 'badge-neutral'}`}>{l.status}</span>
              </div>
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>
              Target: <code>{l.targetUrl}</code>
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              Provider: {l.providerName} • Raw Clicks: {l.rawClicks ?? 'Not Available'} • Valid Views:{' '}
              {l.validMonetizedViews ?? 'Not Available'} • {formatTimestamp(l.createdAt)}
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  void navigator.clipboard?.writeText(l.shortUrl);
                  sound.tap();
                  onNotify('info', 'Copied short URL');
                }}
              >
                <Copy size={14} /> Copy
              </button>
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  await api.toggleLinkStatus(l.id, l.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE');
                  sound.tap();
                  await load(query);
                }}
              >
                {l.status === 'ACTIVE' ? 'Disable' : 'Enable'}
              </button>
            </div>
          </div>
        ))}
        {links.length === 0 && <div className="glass-card">No monetized links generated yet.</div>}
      </div>
    </div>
  );
};
