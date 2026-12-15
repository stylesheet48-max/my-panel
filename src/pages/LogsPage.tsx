import React, { useEffect, useState } from 'react';
import { ScrollText, RefreshCw, Download } from 'lucide-react';
import { api, getApiBaseUrl } from '../api/client';
import { formatTimestamp } from '../utils/format';
import { sound } from '../utils/sound';

interface LogsPageProps {
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

const CATEGORIES = ['', 'SYSTEM', 'SECURITY', 'PARTNER', 'YOUTUBE', 'TELEGRAM', 'MONETIZATION', 'CONFIG', 'BACKUP'];
const SEVERITIES = ['', 'INFO', 'WARN', 'ERROR'];

export const LogsPage: React.FC<LogsPageProps> = ({ onNotify }) => {
  const [logs, setLogs] = useState<Awaited<ReturnType<typeof api.getLogs>>['logs']>([]);
  const [category, setCategory] = useState('');
  const [severity, setSeverity] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async (cat = category, sev = severity) => {
    try {
      const res = await api.getLogs(cat, sev);
      setLogs(res.logs);
    } catch (err) {
      onNotify('error', 'Failed to load activity logs', err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(category, severity);
  }, [category, severity]);

  const badgeForSeverity = (sev: string) => {
    if (sev === 'ERROR') return 'badge-err';
    if (sev === 'WARN') return 'badge-warn';
    return 'badge-neutral';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-gap)' }}>
      <div
        className="glass-card animate-enter"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <ScrollText size={18} color="#475569" /> Activity &amp; Security Audit Logs
          </h2>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 4 }}>
            Secrets, tokens, and passwords are automatically redacted before storage.
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="select"
            style={{ width: 'auto' }}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter logs by category"
          >
            {CATEGORIES.map((c) => (
              <option key={c || 'ALL_CAT'} value={c}>
                {c || 'All Categories'}
              </option>
            ))}
          </select>

          <select
            className="select"
            style={{ width: 'auto' }}
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            aria-label="Filter logs by severity"
          >
            {SEVERITIES.map((s) => (
              <option key={s || 'ALL_SEV'} value={s}>
                {s || 'All Severities'}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="btn"
            onClick={() => {
              sound.tap();
              void load();
            }}
          >
            <RefreshCw size={14} /> Refresh
          </button>

          <a className="btn btn-primary" href={`${getApiBaseUrl()}/api/logs/export`} download="activity-logs.json" onClick={() => sound.tap()}>
            <Download size={14} /> Export JSON
          </a>
        </div>
      </div>

      {loading && logs.length === 0 ? (
        <div className="glass-card">Loading audit logs…</div>
      ) : logs.length === 0 ? (
        <div className="glass-card" style={{ color: 'var(--text-secondary)' }}>
          No log entries match the selected filters.
        </div>
      ) : (
        <div className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {logs.map((entry) => (
            <div key={entry.id} className="glass-subcard" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span className={`badge ${badgeForSeverity(entry.severity)}`}>{entry.severity}</span>
                  <span className="badge badge-neutral">{entry.category}</span>
                  <span style={{ fontWeight: 700, fontSize: '0.86rem' }}>{entry.action}</span>
                </div>
                <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                  {entry.actor_type} • {formatTimestamp(entry.created_at)}
                </span>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', wordBreak: 'break-word' }}>
                {entry.target ? <>Target: <code>{entry.target}</code> — </> : null}
                {entry.outcome}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
