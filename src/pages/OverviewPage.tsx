import React, { useEffect, useState } from 'react';
import {
  RefreshCw,
  Wallet,
  Film,
  Users,
  Link2,
  Send,
  Cpu,
  Youtube,
  LayoutDashboard,
  ArrowRight,
  Activity,
  Plug,
  Server,
} from 'lucide-react';
import type { AdminRoute } from '../types';
import { api } from '../api/client';
import { formatBytes, formatUptime } from '../utils/format';
import { RadialGauge } from '../components/RadialGauge';
import { sound } from '../utils/sound';

interface OverviewPageProps {
  onNavigate: (route: AdminRoute) => void;
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({ onNavigate, onNotify }) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getOverview>> | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      setData(await api.getOverview());
    } catch (err) {
      onNotify('error', 'Failed to load overview', err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading && !data) {
    return <div className="glass-card animate-enter">Loading platform overview…</div>;
  }
  if (!data) return null;

  const { metrics, earnings, counts, health } = data;
  const fsInfo = metrics.storage.filesystem;
  const storagePercent =
    fsInfo && fsInfo.totalBytes > 0 ? Math.round(((fsInfo.totalBytes - fsInfo.freeBytes) / fsInfo.totalBytes) * 1000) / 10 : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-gap)' }}>
      {/* Hero Banner Card */}
      <div
        className="glass-card animate-enter"
        style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="icon-pill" style={{ width: 38, height: 38, borderRadius: 11, background: 'rgba(236,72,153,0.16)', color: '#db2777' }}>
            <LayoutDashboard size={19} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Platform Overview (Combined Team View)</h2>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
              <span className={`badge ${health.youtubeConnected ? 'badge-ok' : 'badge-neutral'}`}>
                YouTube OAuth: {health.youtubeConnected ? 'Connected (Private-Only)' : 'Not Connected'}
              </span>
              <span className={`badge ${health.telegramConfigured ? 'badge-ok' : 'badge-neutral'}`}>
                Telegram: {health.pollingEnabled ? 'Polling Active' : health.telegramConfigured ? 'Configured (Paused)' : 'Not Configured'}
              </span>
            </div>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            sound.tap();
            void load();
          }}
        >
          <RefreshCw size={14} /> Refresh Metrics
        </button>
      </div>

      {/* Host & Combined Team Metrics (2-col mobile / 4-col desktop) */}
      <div className="grid-dashboard-cards">
        <RadialGauge
          label="CPU Usage"
          percent={metrics.cpu.value}
          valueText={metrics.cpu.value === null ? 'Not Available' : `${metrics.cpu.value}%`}
          subText={metrics.cpu.note || metrics.arch}
          color="#ec4899"
        />
        <RadialGauge
          label="RAM Usage"
          percent={metrics.ram.usedPercent}
          valueText={formatBytes(metrics.ram.usedBytes)}
          subText={`of ${formatBytes(metrics.ram.totalBytes)}`}
          color="#8b5cf6"
        />
        <RadialGauge
          label="Storage"
          percent={storagePercent}
          valueText={fsInfo ? formatBytes(fsInfo.usedBytes) : 'Not Available'}
          subText={fsInfo ? `${formatBytes(fsInfo.freeBytes)} free` : formatBytes(metrics.storage.totalAppBytes)}
          color="#06b6d4"
        />

        <div
          className="glass-card interactive animate-enter"
          style={{ borderTop: '3px solid #10b981', cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
          onClick={() => {
            sound.navigate();
            onNavigate('earnings');
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>COMBINED EARNINGS</span>
            <span className="icon-pill-sm" style={{ background: 'rgba(16,185,129,0.16)', color: '#059669' }}>
              <Wallet size={14} />
            </span>
          </div>
          <div style={{ fontSize: '1.16rem', fontWeight: 700, marginTop: 6 }}>
            {earnings.combinedRevenueUsd !== null ? `$${earnings.combinedRevenueUsd.toFixed(2)}` : 'Not Available'}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: 3 }}>
            {earnings.centralAccountProvider} • {earnings.totalMonetizedLinks} links
          </div>
        </div>

        <div
          className="glass-card interactive animate-enter"
          style={{ borderTop: '3px solid #9333ea', cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
          onClick={() => {
            sound.navigate();
            onNavigate('videos');
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>LOCAL VIDEOS</span>
            <span className="icon-pill-sm" style={{ background: 'rgba(168,85,247,0.16)', color: '#9333ea' }}>
              <Film size={14} />
            </span>
          </div>
          <div style={{ fontSize: '1.24rem', fontWeight: 700, marginTop: 6 }}>{counts.videos}</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Panel data {formatBytes(metrics.storage.totalAppBytes)}</div>
        </div>

        <div
          className="glass-card interactive animate-enter"
          style={{ borderTop: '3px solid #dc2626', cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
          onClick={() => {
            sound.navigate();
            onNavigate('youtube');
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>YT PRIVATE</span>
            <span className="icon-pill-sm" style={{ background: 'rgba(239,68,68,0.15)', color: '#dc2626' }}>
              <Youtube size={14} />
            </span>
          </div>
          <div style={{ fontSize: '1.24rem', fontWeight: 700, marginTop: 6 }}>{counts.youtubePrivateUploads}</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Strictly Private Locked</div>
        </div>

        <div
          className="glass-card interactive animate-enter"
          style={{ borderTop: '3px solid #059669', cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
          onClick={() => {
            sound.navigate();
            onNavigate('partners');
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>PARTNERS</span>
            <span className="icon-pill-sm" style={{ background: 'rgba(16,185,129,0.16)', color: '#059669' }}>
              <Users size={14} />
            </span>
          </div>
          <div style={{ fontSize: '1.24rem', fontWeight: 700, marginTop: 6 }}>
            {counts.activePartners} / {counts.maxPartners}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Whitelisted Active</div>
        </div>

        <div
          className="glass-card interactive animate-enter"
          style={{ borderTop: '3px solid #0284c7', cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
          onClick={() => {
            sound.navigate();
            onNavigate('telegram');
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)' }}>MAIN CHANNEL</span>
            <span className="icon-pill-sm" style={{ background: 'rgba(14,165,233,0.16)', color: '#0284c7' }}>
              <Send size={14} />
            </span>
          </div>
          <div style={{ fontSize: '1.24rem', fontWeight: 700, marginTop: 6 }}>{counts.publishedTelegramPosts}</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            {counts.urlSubmissions} URLs • {counts.jobs.PENDING || 0} queued
          </div>
        </div>
      </div>

      {/* Live Automation Pipeline & Host Operations Grid (real telemetry only) */}
      <div className="grid-two">
        <div className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: '0.96rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="icon-pill-sm" style={{ background: 'rgba(245,158,11,0.16)', color: '#d97706' }}>
                <Link2 size={14} />
              </span>
              Partner Automation Pipeline
            </h3>
            <button type="button" className="btn" onClick={() => onNavigate('urls')}>
              Process URL <ArrowRight size={13} />
            </button>
          </div>

          <div className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>1. Private Partner Whitelist</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Authorized group senders capped strictly at 4</div>
            </div>
            <span className="badge badge-ok">{counts.activePartners} / {counts.maxPartners}</span>
          </div>

          <div className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>2. URL Validation &amp; Dedup</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>7 platforms + SSRF block + SHA-256 hash check</div>
            </div>
            <span className="badge badge-neutral">{counts.urlSubmissions} URLs</span>
          </div>

          <div className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>3. Central Shortener &amp; Publish</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                {earnings.centralAccountProvider} • Auto-publish to Main Channel
              </div>
            </div>
            <span className="badge badge-neutral">{earnings.totalMonetizedLinks} links</span>
          </div>
        </div>

        <div className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: '0.96rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="icon-pill-sm" style={{ background: 'rgba(20,184,166,0.16)', color: '#0d9488' }}>
                <Server size={14} />
              </span>
              Runtime &amp; Operations Telemetry
            </h3>
            <button type="button" className="btn btn-primary" onClick={() => onNavigate('jobs')}>
              <Cpu size={14} /> View Jobs
            </button>
          </div>

          <div className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Host Platform &amp; Uptime</span>
            <strong style={{ fontSize: '0.84rem' }}>
              {metrics.platform} ({metrics.arch}) • {formatUptime(metrics.appUptimeMs)}
            </strong>
          </div>

          <div className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Background Job Queue</span>
            <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>
              Pending: {counts.jobs.PENDING || 0} • Running: {counts.jobs.RUNNING || 0} • Done: {counts.jobs.SUCCEEDED || 0}
            </span>
          </div>

          <div className="glass-subcard" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            <Activity size={14} style={{ verticalAlign: 'middle', marginRight: 6, color: '#059669' }} />
            {earnings.availabilityMessage}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 'auto' }}>
            <button type="button" className="btn" onClick={() => onNavigate('providers')}>
              <Plug size={13} /> API Providers
            </button>
            <button type="button" className="btn" onClick={() => onNavigate('monitoring')}>
              <Activity size={13} /> System Monitoring
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
