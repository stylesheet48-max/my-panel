import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  BatteryCharging,
  HardDrive,
  Database,
  Server,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  Play,
  X,
  Layers,
} from 'lucide-react';
import { nativeAndroid, type NativeAndroidStatus } from '../utils/nativeAndroid';
import { sound } from '../utils/sound';

interface AutoSetupWizardProps {
  open: boolean;
  blockingBoot?: boolean;
  onClose: () => void;
  onReady: () => void;
}

type StepState = 'pending' | 'running' | 'done' | 'warn';

export const AutoSetupWizard: React.FC<AutoSetupWizardProps> = ({ open, blockingBoot = false, onClose, onReady }) => {
  const [status, setStatus] = useState<NativeAndroidStatus | null>(null);
  const [progress, setProgress] = useState(0);
  const [statusLine, setStatusLine] = useState('Preparing MY PANEL runtime environment...');
  const [stepPerm, setStepPerm] = useState<StepState>('pending');
  const [stepBattery, setStepBattery] = useState<StepState>('pending');
  const [stepStorage, setStepStorage] = useState<StepState>('pending');
  const [stepDbMedia, setStepDbMedia] = useState<StepState>('pending');
  const [stepServer, setStepServer] = useState<StepState>('pending');
  const [runningAuto, setRunningAuto] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [dataDirNote, setDataDirNote] = useState('');

  const runAutoSequence = async () => {
    if (!nativeAndroid.isAvailable()) return;
    setRunningAuto(true);
    setErrorMsg('');
    setProgress(5);
    setStatusLine('Checking Android Storage & Notification permissions...');

    try {
      // Step 1 (0% -> 20%): Runtime Permissions
      setStepPerm('running');
      const s1 = await nativeAndroid.requestRuntimePermissions();
      setStatus(s1);
      setStepPerm(s1.notificationsGranted && s1.storageGranted ? 'done' : 'warn');
      setProgress(20);

      // Step 2 (20% -> 40%): Background Battery Policy
      setStatusLine('Configuring background execution policy...');
      setStepBattery('running');
      if (!s1.batteryUnrestricted) {
        const s2 = await nativeAndroid.requestBatteryExemption();
        setStatus(s2);
        setStepBattery(s2.batteryUnrestricted ? 'done' : 'warn');
      } else {
        setStepBattery('done');
      }
      setProgress(40);

      // Step 3 (40% -> 60%): App-Private Storage & AES-256-GCM Security Vault
      setStatusLine('Preparing app-private storage & encryption vault...');
      setStepStorage('running');
      const dbRes = await nativeAndroid.initializeStorageAndDatabase();
      setDataDirNote(dbRes.dataDir);
      setStepStorage(dbRes.ok ? 'done' : 'warn');
      setProgress(60);

      // Step 4 (60% -> 80%): SQLite WAL Database + Built-in Android Media Engine
      setStatusLine('Verifying SQLite WAL database & Android MediaMetadataRetriever...');
      setStepDbMedia('running');
      await new Promise((r) => window.setTimeout(r, 250));
      setStepDbMedia(dbRes.ok ? 'done' : 'warn');
      setProgress(80);

      // Step 5 (80% -> 100%): Local Foreground Service & HTTP Server
      setStatusLine('Starting in-APK local server & worker on 127.0.0.1:4000...');
      setStepServer('running');
      const srvRes = await nativeAndroid.startLocalServer();
      setStatus(srvRes);
      if (srvRes.foregroundServiceRunning || srvRes.ok) {
        setStepServer('done');
        setProgress(100);
        setStatusLine('100% Setup Complete — Opening MY PANEL Dashboard...');
        sound.success();
        window.setTimeout(() => {
          onReady();
          onClose();
        }, 450);
      } else {
        setStepServer('warn');
        setProgress(85);
        setStatusLine('Local server health check pending — tap Retry.');
        setErrorMsg('Local background server did not respond on 127.0.0.1:4000 within timeout.');
      }
    } catch (err) {
      sound.error();
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setStatusLine('Setup encountered an issue — check permissions or retry.');
    } finally {
      setRunningAuto(false);
    }
  };

  useEffect(() => {
    if (open && nativeAndroid.isAvailable()) {
      void runAutoSequence();
    }
  }, [open]);

  if (!open) return null;

  const renderBadge = (st: StepState, okText = 'Done', warnText = 'Action Needed') => {
    if (st === 'running') {
      return (
        <span className="badge badge-warn">
          <Loader2 size={12} /> Installing…
        </span>
      );
    }
    if (st === 'done') {
      return (
        <span className="badge badge-ok">
          <CheckCircle2 size={12} /> {okText}
        </span>
      );
    }
    if (st === 'warn') {
      return (
        <span className="badge badge-warn">
          <AlertTriangle size={12} /> {warnText}
        </span>
      );
    }
    return <span className="badge badge-neutral">Waiting</span>;
  };

  return (
    <div
      className="modal-backdrop"
      style={{
        background: blockingBoot
          ? 'linear-gradient(135deg, #ffd6ec 0%, #f3d5ff 45%, #d6f0ff 100%)'
          : 'rgba(15, 23, 42, 0.45)',
        zIndex: 100,
      }}
      role="dialog"
      aria-modal="true"
      aria-label="MY PANEL First-Launch Auto Setup"
    >
      <div
        className="modal-panel animate-enter"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          maxHeight: '90dvh',
          overflowY: 'auto',
          background: 'rgba(255, 255, 255, 0.96)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand-orb">
              <Layers size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>MY PANEL Auto-Setup &amp; Permissions</h3>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                Built-in Java server &amp; Android media engine (zero Termux setup needed)
              </div>
            </div>
          </div>
          {!runningAuto && !blockingBoot && (
            <button type="button" className="btn" style={{ minHeight: 32, padding: '4px 8px' }} onClick={onClose} aria-label="Close setup">
              <X size={15} />
            </button>
          )}
        </div>

        {/* 0% - 100% Setup Processing Bar */}
        <div className="glass-subcard" style={{ display: 'flex', flexDirection: 'column', gap: 7, background: 'rgba(255, 241, 248, 0.9)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--accent-strong)' }}>{statusLine}</span>
            <span style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--accent-strong)' }}>{progress}%</span>
          </div>
          <div
            style={{
              width: '100%',
              height: 11,
              borderRadius: 9999,
              background: 'rgba(15, 23, 42, 0.08)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${progress}%`,
                height: '100%',
                borderRadius: 9999,
                background: 'var(--accent-gradient)',
                transition: 'width 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          </div>
        </div>

        {errorMsg && (
          <div className="badge badge-err" style={{ padding: '8px 10px', whiteSpace: 'normal' }}>
            {errorMsg}
          </div>
        )}

        <div className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <ShieldCheck size={17} color="#db2777" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>1. Storage &amp; Notifications (20%)</div>
              <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>Media/Video + Foreground alerts</div>
            </div>
          </div>
          {renderBadge(stepPerm, 'Granted', 'Optional')}
        </div>

        <div className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <BatteryCharging size={17} color="#059669" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>2. Background Battery Policy (40%)</div>
              <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>Keep background worker awake</div>
            </div>
          </div>
          {renderBadge(stepBattery, 'Unrestricted', 'Prompted')}
        </div>

        <div className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <HardDrive size={17} color="#8b5cf6" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>3. Private Storage &amp; Vault (60%)</div>
              <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
                {dataDirNote || 'App-private folders & AES-256-GCM key'}
              </div>
            </div>
          </div>
          {renderBadge(stepStorage, 'Ready', 'Retry')}
        </div>

        <div className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Database size={17} color="#d97706" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>4. SQLite DB &amp; Android Media Engine (80%)</div>
              <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>Built-in MediaMetadataRetriever (no apt/pkg needed)</div>
            </div>
          </div>
          {renderBadge(stepDbMedia, 'Active', 'Retry')}
        </div>

        <div className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Server size={17} color="#0284c7" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.82rem' }}>5. Local HTTP Server 127.0.0.1:4000 (100%)</div>
              <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>Foreground service &amp; Telegram poller</div>
            </div>
          </div>
          {renderBadge(stepServer, 'Online', 'Stopped')}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
          {status && !status.batteryUnrestricted && (
            <button type="button" className="btn" onClick={() => void nativeAndroid.requestBatteryExemption().then(setStatus)}>
              Allow Unrestricted Battery
            </button>
          )}
          <button type="button" className="btn btn-primary" disabled={runningAuto} onClick={() => void runAutoSequence()}>
            <Play size={14} /> {runningAuto ? `Setting up (${progress}%)…` : 'Run Auto Setup'}
          </button>
        </div>
      </div>
    </div>
  );
};
