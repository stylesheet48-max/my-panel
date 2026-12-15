import React, { useEffect, useState } from 'react';
import { ShieldCheck, BatteryCharging, HardDrive, Server, CheckCircle2, Loader2, AlertTriangle, Play, X } from 'lucide-react';
import { nativeAndroid, type NativeAndroidStatus } from '../utils/nativeAndroid';
import { sound } from '../utils/sound';

interface AutoSetupWizardProps {
  open: boolean;
  onClose: () => void;
  onReady: () => void;
}

type StepState = 'pending' | 'running' | 'done' | 'warn';

export const AutoSetupWizard: React.FC<AutoSetupWizardProps> = ({ open, onClose, onReady }) => {
  const [status, setStatus] = useState<NativeAndroidStatus | null>(null);
  const [stepPerm, setStepPerm] = useState<StepState>('pending');
  const [stepBattery, setStepBattery] = useState<StepState>('pending');
  const [stepStorage, setStepStorage] = useState<StepState>('pending');
  const [stepServer, setStepServer] = useState<StepState>('pending');
  const [runningAuto, setRunningAuto] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [dataDirNote, setDataDirNote] = useState('');

  const runAutoSequence = async () => {
    if (!nativeAndroid.isAvailable()) return;
    setRunningAuto(true);
    setErrorMsg('');

    try {
      // Step 1: Runtime Permissions (Notifications + Storage/Media)
      setStepPerm('running');
      const s1 = await nativeAndroid.requestRuntimePermissions();
      setStatus(s1);
      setStepPerm(s1.notificationsGranted && s1.storageGranted ? 'done' : 'warn');

      // Step 2: Background Battery Optimization Exemption (if not already unrestricted)
      setStepBattery('running');
      if (!s1.batteryUnrestricted) {
        const s2 = await nativeAndroid.requestBatteryExemption();
        setStatus(s2);
        setStepBattery(s2.batteryUnrestricted ? 'done' : 'warn');
      } else {
        setStepBattery('done');
      }

      // Step 3: App-Private Storage & SQLite WAL Database Initialization
      setStepStorage('running');
      const dbRes = await nativeAndroid.initializeStorageAndDatabase();
      setDataDirNote(dbRes.dataDir);
      setStepStorage(dbRes.ok ? 'done' : 'warn');

      // Step 4: Start Foreground Local Backend Service on 127.0.0.1:4000
      setStepServer('running');
      const srvRes = await nativeAndroid.startLocalServer();
      setStatus(srvRes);
      if (srvRes.foregroundServiceRunning || srvRes.ok) {
        setStepServer('done');
        sound.success();
        onReady();
        window.setTimeout(() => {
          onClose();
        }, 700);
      } else {
        setStepServer('warn');
        setErrorMsg('Local background server is starting; tap Retry if health check timed out.');
      }
    } catch (err) {
      sound.error();
      setErrorMsg(err instanceof Error ? err.message : String(err));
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

  const renderBadge = (st: StepState, okText = 'Ready', warnText = 'Optional / Tap') => {
    if (st === 'running') {
      return (
        <span className="badge badge-warn">
          <Loader2 size={12} /> Running…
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
    return <span className="badge badge-neutral">Pending</span>;
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Android Auto Setup & Permissions">
      <div className="modal-panel animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '88dvh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand-orb">
              <Server size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.04rem' }}>In-App Backend Auto-Setup</h3>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                Step-by-step local server, database &amp; Android permissions
              </div>
            </div>
          </div>
          {!runningAuto && (
            <button type="button" className="btn" style={{ minHeight: 32, padding: '4px 8px' }} onClick={onClose} aria-label="Close setup">
              <X size={15} />
            </button>
          )}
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
              <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>1. Storage &amp; Notification Permissions</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Media/Video access + Foreground Service alerts</div>
            </div>
          </div>
          {renderBadge(stepPerm, 'Granted', 'Tap Grant')}
        </div>

        <div className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <BatteryCharging size={17} color="#059669" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>2. Background Execution (Battery)</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Prevents Android OS from sleeping local server</div>
            </div>
          </div>
          {renderBadge(stepBattery, 'Unrestricted', 'Prompted')}
        </div>

        <div className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <HardDrive size={17} color="#8b5cf6" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>3. App-Private Storage &amp; SQLite DB</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                {dataDirNote ? dataDirNote : 'Initializes panel-data/ & panel_platform.db'}
              </div>
            </div>
          </div>
          {renderBadge(stepStorage, 'Initialized', 'Retry')}
        </div>

        <div className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Server size={17} color="#0284c7" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>4. Local Server (127.0.0.1:4000)</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Foreground service + Telegram polling worker</div>
            </div>
          </div>
          {renderBadge(stepServer, 'Running', 'Stopped')}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
          {status && !status.batteryUnrestricted && (
            <button
              type="button"
              className="btn"
              onClick={() => void nativeAndroid.requestBatteryExemption().then(setStatus)}
            >
              Allow Unrestricted Battery
            </button>
          )}
          <button type="button" className="btn btn-primary" disabled={runningAuto} onClick={() => void runAutoSequence()}>
            <Play size={14} /> {runningAuto ? 'Running Auto Setup…' : 'Run Auto Setup'}
          </button>
        </div>
      </div>
    </div>
  );
};
