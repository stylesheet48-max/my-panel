import React, { useEffect, useState } from 'react';
import { Activity, RefreshCw, Server } from 'lucide-react';
import { api } from '../api/client';
import { formatBytes, formatUptime } from '../utils/format';
import { RadialGauge } from '../components/RadialGauge';
import { sound } from '../utils/sound';

interface MonitoringPageProps {
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export const MonitoringPage: React.FC<MonitoringPageProps> = ({ onNotify }) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getSystemMetrics>> | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      setData(await api.getSystemMetrics());
    } catch (err) {
      onNotify('error', 'Failed to load system metrics', err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading && !data) {
    return <div className="glass-card animate-enter">Loading system telemetry…</div>;
  }
  if (!data) return null;

  const { metrics } = data;
  const fsInfo = metrics.storage.filesystem;
  const storagePercent =
    fsInfo && fsInfo.totalBytes > 0
      ? Math.round(((fsInfo.totalBytes - fsInfo.freeBytes) / fsInfo.totalBytes) * 1000) / 10
      : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-gap)' }}>
      <div
        className="glass-card animate-enter"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Activity size={18} color="#0d9488" /> System Monitoring (Termux / Host)
          </h2>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 4 }}>
            {metrics.platform} ({metrics.arch}) • Node {metrics.nodeVersion} • App Uptime {formatUptime(metrics.appUptimeMs)}
          </div>
        </div>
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
      </div>

      <div className="grid-metrics">
        <RadialGauge
          label="CPU Usage"
          percent={metrics.cpu.value}
          valueText={metrics.cpu.availability === 'available' ? `${metrics.cpu.value ?? 0}%` : 'Not Available'}
          subText={metrics.cpu.note || 'Host CPU telemetry'}
          color="#ec4899"
        />

        <RadialGauge
          label="RAM Usage"
          percent={metrics.ram.usedPercent}
          valueText={`${metrics.ram.usedPercent}%`}
          subText={`${formatBytes(metrics.ram.usedBytes)} / ${formatBytes(metrics.ram.totalBytes)}`}
          color="#0284c7"
        />

        <RadialGauge
          label="Disk Storage"
          percent={storagePercent}
          valueText={storagePercent !== null ? `${storagePercent}%` : 'Not Available'}
          subText={fsInfo ? `${formatBytes(fsInfo.freeBytes)} free` : 'StatFs unavailable'}
          color="#8b5cf6"
        />

        <div className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', fontWeight: 600 }}>
            <Server size={14} color="#059669" /> Process RSS
          </div>
          <div className="metric-value" style={{ fontSize: '1.15rem' }}>
            {formatBytes(metrics.ram.processRssBytes)}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
            Panel Data: {formatBytes(metrics.storage.totalAppBytes)}
          </div>
        </div>
      </div>

      <div className="glass-card animate-enter">
        <h3 style={{ margin: '0 0 10px', fontSize: '0.98rem' }}>Local Storage Breakdown (panel-data/)</h3>
        <div className="grid-metrics">
          {Object.entries(metrics.storage.categories).map(([cat, bytes]) => (
            <div key={cat} className="glass-subcard">
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>{cat}</div>
              <div style={{ fontWeight: 700, fontSize: '1rem', marginTop: 4 }}>{formatBytes(bytes)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
