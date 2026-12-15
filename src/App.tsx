import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Menu, Layers, Volume2, VolumeX, LogOut, Lock, CheckCircle2, AlertTriangle, Info, Smartphone, Server, X } from 'lucide-react';
import { AutoSetupWizard } from './components/AutoSetupWizard';
import { isNativeAndroidApp, nativeAndroid } from './utils/nativeAndroid';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
import type { AdminRoute, PlatformSettingsSanitized, ToastNotice } from './types';
import { api } from './api/client';
import { sound } from './utils/sound';
import { Sidebar } from './components/Sidebar';
import { OverviewPage } from './pages/OverviewPage';
import { VideosPage } from './pages/VideosPage';
import { YouTubePage } from './pages/YouTubePage';
import { TelegramPage } from './pages/TelegramPage';
import { PartnersPage } from './pages/PartnersPage';
import { UrlsPage } from './pages/UrlsPage';
import { LinksPage } from './pages/LinksPage';
import { EarningsPage } from './pages/EarningsPage';
import { WithdrawalsPage } from './pages/WithdrawalsPage';
import { ProvidersPage } from './pages/ProvidersPage';
import { MonitoringPage } from './pages/MonitoringPage';
import { JobsPage } from './pages/JobsPage';
import { LogsPage } from './pages/LogsPage';
import { SecurityPage } from './pages/SecurityPage';
import { GeneralPage } from './pages/GeneralPage';

const ROUTE_TO_PATH: Record<AdminRoute, string> = {
  overview: '/overview',
  videos: '/videos',
  youtube: '/youtube',
  telegram: '/telegram',
  partners: '/partners',
  urls: '/urls',
  links: '/links',
  earnings: '/earnings',
  withdrawals: '/withdrawals',
  providers: '/settings/providers',
  monitoring: '/monitoring',
  jobs: '/jobs',
  logs: '/logs',
  security: '/settings/security',
  general: '/settings/general',
};

const ROUTE_LABELS: Record<AdminRoute, string> = {
  overview: 'Overview Dashboard',
  videos: 'Video Manager',
  youtube: 'YouTube (Private-Only)',
  telegram: 'Telegram Manager',
  partners: 'Partner Management',
  urls: 'URL Processing',
  links: 'Monetized Links',
  earnings: 'Team Earnings Analytics',
  withdrawals: 'UPI Withdrawals',
  providers: 'API Provider Settings',
  monitoring: 'System Monitoring',
  jobs: 'Background Jobs',
  logs: 'Activity Logs',
  security: 'Security & Backups',
  general: 'General & Appearance',
};

function pathToRoute(pathname: string): AdminRoute {
  const clean = pathname.replace(/\/+$/, '') || '/overview';
  for (const [route, p] of Object.entries(ROUTE_TO_PATH)) {
    if (clean === p) return route as AdminRoute;
  }
  return 'overview';
}

function applyAppearanceToDom(app: PlatformSettingsSanitized['appearance']) {
  const root = document.documentElement;
  let colorMode: 'light' | 'dark' = 'light';
  if (app.colorMode === 'dark') colorMode = 'dark';
  else if (app.colorMode === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    colorMode = 'dark';
  }
  root.setAttribute('data-color-mode', colorMode);
  root.setAttribute('data-theme', app.theme);
  root.setAttribute('data-accent', app.accent);
  root.setAttribute('data-density', app.compactLayout ? 'compact' : 'comfortable');
  root.setAttribute('data-glass', app.glassmorphism ? 'on' : 'off');
  root.setAttribute('data-blur', app.glassmorphism ? 'on' : 'off');
  root.setAttribute('data-animations', app.animationsEnabled ? 'on' : 'off');
  sound.enabled = app.uiSoundsEnabled;
}

export const App: React.FC = () => {
  const [route, setRoute] = useState<AdminRoute>(() => pathToRoute(window.location.pathname));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [platformName, setPlatformName] = useState('MY PANEL');
  const [soundsEnabled, setSoundsEnabled] = useState(true);
  const [auth, setAuth] = useState<Awaited<ReturnType<typeof api.getAuthMe>> | null>(null);
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [notifications, setNotifications] = useState<Array<ToastNotice & { time: string; read: boolean }>>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isNativeApp, setIsNativeApp] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [serverReady, setServerReady] = useState(false);
  const [setupTick, setSetupTick] = useState(0);

  const notify = useCallback((kind: 'success' | 'error' | 'info', title: string, detail?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const notice: ToastNotice = { id, kind, title, detail };
    setToasts((prev) => [notice, ...prev].slice(0, 3));
    setNotifications((prev) => [{ ...notice, time: new Date().toLocaleTimeString(), read: false }, ...prev].slice(0, 20));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const me = await api.getAuthMe();
      setAuth(me);
      if (!me.authRequired || me.authenticated) {
        const cfg = await api.getSettings();
        setPlatformName(cfg.applied.general.platformName || 'MY PANEL');
        setSoundsEnabled(cfg.applied.appearance.uiSoundsEnabled);
        applyAppearanceToDom(cfg.applied.appearance);
        document.title = `${cfg.applied.general.platformName || 'MY PANEL'} — Admin`;
      }
    } catch {
      // Backend might be warming up; individual screens surface errors cleanly
    }
  }, []);

  useEffect(() => {
    void refreshBootstrap();
    const onPop = () => setRoute(pathToRoute(window.location.pathname));
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    const nativeApp = isNativeAndroidApp();
    setIsStandalone(Boolean(standalone));
    setIsNativeApp(nativeApp);
    if (nativeApp && nativeAndroid.isAvailable()) {
      void nativeAndroid.getStatus().then((st) => {
        setServerReady(st.foregroundServiceRunning);
        if (!st.foregroundServiceRunning || !st.notificationsGranted || !st.storageGranted) {
          setSetupOpen(true);
        }
      });
    }
    window.addEventListener('popstate', onPop);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, [refreshBootstrap]);

  const navigate = useCallback((next: AdminRoute) => {
    setRoute(next);
    setMobileMenuOpen(false);
    setNotifOpen(false);
    const targetPath = ROUTE_TO_PATH[next] || '/overview';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ route: next }, '', targetPath);
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    try {
      await api.login(loginUser, loginPass);
      setLoginPass('');
      sound.success();
      await refreshBootstrap();
      notify('success', 'Signed in to Admin Dashboard');
    } catch (err) {
      sound.error();
      setLoginError(err instanceof Error ? err.message : 'Login failed');
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
      sound.tap();
      await refreshBootstrap();
    } catch (err) {
      notify('error', 'Logout failed', err instanceof Error ? err.message : String(err));
    }
  };

  const toggleSound = () => {
    const next = !soundsEnabled;
    setSoundsEnabled(next);
    sound.enabled = next;
    if (next) sound.tap();
    void api.saveSettings({ appearance: { uiSoundsEnabled: next } }).then(() => api.applySettings()).catch(() => undefined);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const renderPage = () => {
    switch (route) {
      case 'overview':
        return <OverviewPage onNavigate={navigate} onNotify={notify} />;
      case 'videos':
        return <VideosPage onNotify={notify} />;
      case 'youtube':
        return <YouTubePage onNotify={notify} />;
      case 'telegram':
        return <TelegramPage onNotify={notify} />;
      case 'partners':
        return <PartnersPage onNotify={notify} />;
      case 'urls':
        return <UrlsPage onNotify={notify} />;
      case 'links':
        return <LinksPage onNotify={notify} />;
      case 'earnings':
        return <EarningsPage />;
      case 'withdrawals':
        return <WithdrawalsPage onNotify={notify} />;
      case 'providers':
        return <ProvidersPage onNotify={notify} />;
      case 'monitoring':
        return <MonitoringPage onNotify={notify} />;
      case 'jobs':
        return <JobsPage onNotify={notify} />;
      case 'logs':
        return <LogsPage onNotify={notify} />;
      case 'security':
        return <SecurityPage onNotify={notify} onSettingsChanged={refreshBootstrap} />;
      case 'general':
        return <GeneralPage onNotify={notify} onSettingsChanged={refreshBootstrap} />;
      default:
        return <OverviewPage onNavigate={navigate} onNotify={notify} />;
    }
  };

  return (
    <>
      <div className="ambient-canvas" aria-hidden="true">
        <div className="ambient-orb orb-1" />
        <div className="ambient-orb orb-2" />
        <div className="ambient-orb orb-3" />
        <div className="ambient-orb orb-4" />
      </div>

      {auth && auth.authRequired && !auth.authenticated ? (
        <div className="modal-backdrop">
          <form className="modal-panel animate-enter" onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="brand-orb">
                <Lock size={18} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.1rem' }}>{platformName} Sign In</h2>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Admin authentication required</div>
              </div>
            </div>
            {loginError && (
              <div className="badge badge-err" style={{ padding: '6px 10px' }}>
                {loginError}
              </div>
            )}
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Username</label>
              <input className="input" value={loginUser} onChange={(e) => setLoginUser(e.target.value)} required autoFocus />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Password</label>
              <input type="password" className="input" value={loginPass} onChange={(e) => setLoginPass(e.target.value)} required />
            </div>
            <button type="submit" className="btn btn-primary">
              Sign In
            </button>
          </form>
        </div>
      ) : (
        <div className="app-shell">
          <Sidebar
            platformName={platformName}
            activeRoute={route}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
            onNavigate={navigate}
          />

          <div className="main-area">
            <div className="layer-1-frame">
              <header className="topbar">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <button
                    type="button"
                    className="btn mobile-menu-btn"
                    style={{ minHeight: 34, padding: '6px 9px' }}
                    onClick={() => {
                      sound.tap();
                      setMobileMenuOpen(true);
                    }}
                    aria-label="Open menu"
                  >
                    <Menu size={16} />
                  </button>
                  <div className="brand-orb" style={{ width: 32, height: 32, borderRadius: 9 }}>
                    <Layers size={16} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.95rem', lineHeight: 1.15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {platformName}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {ROUTE_LABELS[route]}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, position: 'relative' }}>
                  {isNativeApp && (
                    <button
                      type="button"
                      className="btn"
                      style={{ minHeight: 34, padding: '6px 10px', fontSize: '0.76rem' }}
                      onClick={() => {
                        sound.tap();
                        setSetupOpen(true);
                      }}
                      aria-label="Local Backend & Permissions"
                      title="Local Server & Permissions"
                    >
                      <Server size={14} color={serverReady ? '#059669' : '#d97706'} />
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: 9999,
                          background: serverReady ? '#10b981' : '#f59e0b',
                        }}
                      />
                    </button>
                  )}
                  {!isStandalone && !isNativeApp && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ minHeight: 34, padding: '6px 10px', fontSize: '0.78rem' }}
                      onClick={async () => {
                        sound.tap();
                        if (installPrompt) {
                          await installPrompt.prompt();
                          const choice = await installPrompt.userChoice;
                          if (choice.outcome === 'accepted') {
                            setInstallPrompt(null);
                            notify('success', 'App install started', 'MY PANEL is being added as an Android WebAPK.');
                          }
                        } else {
                          setInstallModalOpen(true);
                        }
                      }}
                      aria-label="Install as Android App"
                      title="Install App / WebAPK"
                    >
                      <Smartphone size={14} /> <span className="header-sound-label">Install App</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn"
                    style={{ minHeight: 34, padding: '6px 10px' }}
                    onClick={toggleSound}
                    aria-label={soundsEnabled ? 'Mute UI sounds' : 'Enable UI sounds'}
                    title={soundsEnabled ? 'UI Sounds ON' : 'UI Sounds OFF'}
                  >
                    {soundsEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                  </button>

                  <button
                    type="button"
                    className="btn"
                    style={{ minHeight: 34, padding: '6px 10px', position: 'relative' }}
                    onClick={() => {
                      sound.tap();
                      const next = !notifOpen;
                      setNotifOpen(next);
                      if (next) {
                        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                      }
                    }}
                    aria-label="Notifications"
                  >
                    <Bell size={15} />
                    {unreadCount > 0 && (
                      <span
                        style={{
                          position: 'absolute',
                          top: 2,
                          right: 3,
                          minWidth: 15,
                          height: 15,
                          borderRadius: 9999,
                          background: 'var(--accent)',
                          color: '#fff',
                          fontSize: '0.62rem',
                          fontWeight: 700,
                          display: 'grid',
                          placeItems: 'center',
                          padding: '0 3px',
                        }}
                      >
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {auth?.authenticated && (
                    <button
                      type="button"
                      className="btn"
                      style={{ minHeight: 34, padding: '6px 10px' }}
                      onClick={() => void handleLogout()}
                      aria-label="Log out"
                      title="Sign out"
                    >
                      <LogOut size={15} />
                    </button>
                  )}

                  {notifOpen && (
                    <div
                      className="notif-popover animate-enter"
                      role="dialog"
                      aria-modal="true"
                      aria-label="Notifications"
                      onClick={() => setNotifOpen(false)}
                    >
                      <div className="notif-sheet" onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className="icon-pill-sm" style={{ background: 'rgba(236,72,153,0.16)', color: '#db2777' }}>
                              <Bell size={14} />
                            </span>
                            <strong style={{ fontSize: '0.96rem' }}>Notifications ({notifications.length})</strong>
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {notifications.length > 0 && (
                              <button
                                type="button"
                                className="btn"
                                style={{ minHeight: 30, padding: '4px 10px', fontSize: '0.75rem' }}
                                onClick={() => setNotifications([])}
                              >
                                Clear All
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn"
                              style={{ minHeight: 30, padding: '4px 8px' }}
                              onClick={() => setNotifOpen(false)}
                              aria-label="Close notifications"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>
                        {notifications.length === 0 ? (
                          <div className="glass-subcard" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', textAlign: 'center', padding: 18 }}>
                            No alerts or notifications right now.
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: '60dvh', overflowY: 'auto' }}>
                            {notifications.map((n) => (
                              <div
                                key={n.id}
                                className="glass-subcard"
                                style={{
                                  padding: 10,
                                  background:
                                    n.kind === 'error'
                                      ? 'rgba(254, 242, 242, 0.96)'
                                      : n.kind === 'success'
                                      ? 'rgba(236, 253, 245, 0.96)'
                                      : 'rgba(248, 250, 252, 0.96)',
                                  borderColor:
                                    n.kind === 'error'
                                      ? 'rgba(239, 68, 68, 0.28)'
                                      : n.kind === 'success'
                                      ? 'rgba(16, 185, 129, 0.28)'
                                      : 'rgba(148, 163, 184, 0.28)',
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                  <span style={{ fontWeight: 700, fontSize: '0.82rem' }}>{n.title}</span>
                                  <span className={`badge ${n.kind === 'error' ? 'badge-err' : n.kind === 'success' ? 'badge-ok' : 'badge-neutral'}`}>
                                    {n.kind}
                                  </span>
                                </div>
                                {n.detail && <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: 3 }}>{n.detail}</div>}
                                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 3 }}>{n.time}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </header>

              <main className="workspace-scroll" key={setupTick}>{renderPage()}</main>
            </div>
          </div>
        </div>
      )}

      <AutoSetupWizard
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        onReady={() => {
          setServerReady(true);
          setSetupTick((n) => n + 1);
          void refreshBootstrap();
          notify('success', 'In-App Backend & Worker Running', 'Local server active on 127.0.0.1:4000');
        }}
      />

      {installModalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Install MY PANEL App">
          <div className="modal-panel animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="brand-orb">
                <Smartphone size={18} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Install {platformName} as App (WebAPK)</h3>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>Standalone Android app without browser bar</div>
              </div>
            </div>
            <div className="glass-subcard" style={{ fontSize: '0.82rem', lineHeight: 1.5 }}>
              <strong>1. Instant Browser Install (Android Chrome / Edge):</strong>
              <div style={{ marginTop: 4, color: 'var(--text-secondary)' }}>
                Open <code>http://127.0.0.1:3000</code> in Chrome, tap the browser menu (<strong>⋮</strong>) and choose{' '}
                <strong>Install app</strong> or <strong>Add to Home screen</strong>. Chrome packages it into a native Android WebAPK icon!
              </div>
            </div>
            <div className="glass-subcard" style={{ fontSize: '0.82rem', lineHeight: 1.5 }}>
              <strong>2. Native Capacitor <code>.apk</code> Binary:</strong>
              <div style={{ marginTop: 4, color: 'var(--text-secondary)' }}>
                Local Termux has no Java/Android SDK installed, so compile the standalone <code>.apk</code> via GitHub Actions workflow{' '}
                <code>.github/workflows/build-android-apk.yml</code> (<code>my-panel-debug-apk</code>).
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  sound.tap();
                  setInstallModalOpen(false);
                }}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {toasts.length > 0 && (
        <div
          style={{
            position: 'fixed',
            top: 'max(76px, calc(68px + env(safe-area-inset-top)))',
            right: 14,
            zIndex: 90,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            maxWidth: 340,
            width: 'calc(100vw - 28px)',
            pointerEvents: 'none',
          }}
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className="glass-card animate-enter"
              style={{
                padding: '10px 12px',
                background: 'rgba(255, 255, 255, 0.96)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                pointerEvents: 'auto',
                borderColor:
                  t.kind === 'error'
                    ? 'var(--status-err)'
                    : t.kind === 'success'
                    ? 'var(--status-ok)'
                    : 'var(--glass-border-strong)',
              }}
            >
              {t.kind === 'error' ? (
                <AlertTriangle size={16} color="var(--status-err)" style={{ flexShrink: 0, marginTop: 2 }} />
              ) : t.kind === 'success' ? (
                <CheckCircle2 size={16} color="var(--status-ok)" style={{ flexShrink: 0, marginTop: 2 }} />
              ) : (
                <Info size={16} color="var(--accent)" style={{ flexShrink: 0, marginTop: 2 }} />
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{t.title}</div>
                {t.detail && (
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: 2, wordBreak: 'break-word' }}>
                    {t.detail}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
};
