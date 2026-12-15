import React from 'react';
import {
  LayoutDashboard,
  Film,
  Youtube,
  Send,
  Users,
  Link2,
  Sparkles,
  Wallet,
  CreditCard,
  Plug,
  Activity,
  Cpu,
  ScrollText,
  Shield,
  Settings,
  Layers,
  X,
} from 'lucide-react';
import type { AdminRoute } from '../types';
import { sound } from '../utils/sound';

interface SidebarProps {
  platformName: string;
  activeRoute: AdminRoute;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (route: AdminRoute) => void;
}

const GROUPS: Array<{
  title: string;
  items: Array<{ route: AdminRoute; label: string; icon: React.ReactNode; bg: string; fg: string }>;
}> = [
  {
    title: 'Core',
    items: [
      { route: 'overview', label: 'Overview', icon: <LayoutDashboard size={15} />, bg: 'rgba(236,72,153,0.15)', fg: '#db2777' },
      { route: 'videos', label: 'Video Manager', icon: <Film size={15} />, bg: 'rgba(168,85,247,0.15)', fg: '#9333ea' },
      { route: 'youtube', label: 'YouTube (Private)', icon: <Youtube size={15} />, bg: 'rgba(239,68,68,0.14)', fg: '#dc2626' },
      { route: 'telegram', label: 'Telegram Manager', icon: <Send size={15} />, bg: 'rgba(14,165,233,0.15)', fg: '#0284c7' },
    ],
  },
  {
    title: 'Automation & Team',
    items: [
      { route: 'partners', label: 'Partners (4 Max)', icon: <Users size={15} />, bg: 'rgba(16,185,129,0.15)', fg: '#059669' },
      { route: 'urls', label: 'URL Processing', icon: <Link2 size={15} />, bg: 'rgba(245,158,11,0.16)', fg: '#d97706' },
      { route: 'links', label: 'Monetized Links', icon: <Sparkles size={15} />, bg: 'rgba(236,72,153,0.15)', fg: '#db2777' },
    ],
  },
  {
    title: 'Team Finance',
    items: [
      { route: 'earnings', label: 'Earnings Analytics', icon: <Wallet size={15} />, bg: 'rgba(16,185,129,0.15)', fg: '#059669' },
      { route: 'withdrawals', label: 'Withdrawals (UPI)', icon: <CreditCard size={15} />, bg: 'rgba(99,102,241,0.15)', fg: '#4f46e5' },
    ],
  },
  {
    title: 'Operations',
    items: [
      { route: 'jobs', label: 'Background Jobs', icon: <Cpu size={15} />, bg: 'rgba(6,182,212,0.15)', fg: '#0891b2' },
      { route: 'monitoring', label: 'System Monitoring', icon: <Activity size={15} />, bg: 'rgba(20,184,166,0.15)', fg: '#0d9488' },
      { route: 'logs', label: 'Activity Logs', icon: <ScrollText size={15} />, bg: 'rgba(100,116,139,0.15)', fg: '#475569' },
    ],
  },
  {
    title: 'Configuration',
    items: [
      { route: 'providers', label: 'API Providers', icon: <Plug size={15} />, bg: 'rgba(249,115,22,0.15)', fg: '#ea580c' },
      { route: 'security', label: 'Security Settings', icon: <Shield size={15} />, bg: 'rgba(239,68,68,0.14)', fg: '#dc2626' },
      { route: 'general', label: 'General Settings', icon: <Settings size={15} />, bg: 'rgba(139,92,246,0.15)', fg: '#7c3aed' },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({ platformName, activeRoute, mobileOpen, onCloseMobile, onNavigate }) => {
  return (
    <>
      <div className={`sidebar-overlay ${mobileOpen ? 'open' : ''}`} onClick={onCloseMobile} />
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Admin Dashboard Sidebar">
        <div className="sidebar-brand-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div className="brand-orb">
              <Layers size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', letterSpacing: '-0.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {platformName}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 500 }}>Video &amp; Monetization</div>
            </div>
          </div>
          <button
            type="button"
            className="btn mobile-menu-btn"
            style={{ minHeight: 32, padding: '4px 8px' }}
            onClick={onCloseMobile}
            aria-label="Close sidebar"
          >
            <X size={15} />
          </button>
        </div>

        <div className="sidebar-menu-shell">
          {GROUPS.map((grp) => (
            <div key={grp.title}>
              <div className="sidebar-section-label">{grp.title}</div>
              <nav className="sidebar-nav">
                {grp.items.map((item) => {
                  const active = activeRoute === item.route;
                  return (
                    <button
                      key={item.route}
                      type="button"
                      className={`sidebar-item ${active ? 'active' : ''}`}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => {
                        sound.navigate();
                        onNavigate(item.route);
                        onCloseMobile();
                      }}
                    >
                      <span
                        style={{
                          width: 26,
                          height: 26,
                          borderRadius: 8,
                          background: active ? 'rgba(255,255,255,0.22)' : item.bg,
                          color: active ? '#fff' : item.fg,
                          display: 'grid',
                          placeItems: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {item.icon}
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          ))}
        </div>
      </aside>
    </>
  );
};
