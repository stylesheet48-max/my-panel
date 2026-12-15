import React, { useEffect, useState } from 'react';
import { Youtube, Lock, Link as LinkIcon, RefreshCw, Unplug, Upload } from 'lucide-react';
import { api } from '../api/client';
import { formatBytes, formatTimestamp } from '../utils/format';
import { sound } from '../utils/sound';
import { ConfirmModal } from '../components/ConfirmModal';

interface YouTubePageProps {
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

/**
 * FR-002 & UI-007: Strictly enforces privacyStatus: 'private'. Zero Public/Unlisted options exist.
 */
export const YouTubePage: React.FC<YouTubePageProps> = ({ onNotify }) => {
  const [status, setStatus] = useState<Awaited<ReturnType<typeof api.getYouTubeStatus>> | null>(null);
  const [videos, setVideos] = useState<Awaited<ReturnType<typeof api.getVideos>>['videos']>([]);
  const [selectedVideoId, setSelectedVideoId] = useState('');
  const [oauthCode, setOauthCode] = useState('');
  const [disconnectOpen, setDisconnectOpen] = useState(false);

  const load = async () => {
    try {
      const [yt, vids] = await Promise.all([api.getYouTubeStatus(), api.getVideos()]);
      setStatus(yt);
      setVideos(vids.videos);
      if (!selectedVideoId && vids.videos[0]) setSelectedVideoId(vids.videos[0].id);
    } catch (err) {
      onNotify('error', 'Failed to load YouTube manager', err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-gap)' }}>
      <div className="glass-card animate-enter" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Youtube size={18} color="#dc2626" /> YouTube Manager
            </h2>
            <span className="badge badge-ok">
              <Lock size={12} /> Privacy: Private Only (Enforced)
            </span>
            <span className={`badge ${status?.auth.connected ? 'badge-ok' : 'badge-warn'}`}>
              {status?.auth.connected ? 'OAuth Connected' : 'OAuth Not Connected'}
            </span>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>
            All uploads lock <code>privacyStatus: "private"</code> and verify privacy after upload completes.
          </div>
        </div>
        <button type="button" className="btn" onClick={() => void load()}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* OAuth 2.0 Connection Card */}
      <div className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h3 style={{ margin: 0, fontSize: '0.96rem' }}>OAuth 2.0 Connection</h3>
        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          Client ID: {status?.auth.hasClientId ? 'Configured' : 'Missing (configure in General Settings / .env)'} • Redirect URI:{' '}
          <code>{status?.auth.redirectUri}</code>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!status?.auth.hasClientId}
            onClick={async () => {
              try {
                const { authUrl } = await api.getYouTubeAuthUrl();
                window.open(authUrl, '_blank', 'noopener,noreferrer');
              } catch (err) {
                onNotify('error', 'OAuth URL failed', err instanceof Error ? err.message : String(err));
              }
            }}
          >
            <LinkIcon size={14} /> Connect Google OAuth
          </button>
          {status?.auth.connected && (
            <button type="button" className="btn btn-danger" onClick={() => setDisconnectOpen(true)}>
              <Unplug size={14} /> Disconnect OAuth
            </button>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input className="input" style={{ flex: 1, minWidth: 200 }} placeholder="Optional: paste OAuth code manually" value={oauthCode} onChange={(e) => setOauthCode(e.target.value)} />
          <button
            type="button"
            className="btn"
            disabled={!oauthCode.trim()}
            onClick={async () => {
              try {
                await api.exchangeYouTubeCode(oauthCode);
                setOauthCode('');
                sound.success();
                onNotify('success', 'YouTube OAuth connected');
                await load();
              } catch (err) {
                sound.error();
                onNotify('error', 'Code exchange failed', err instanceof Error ? err.message : String(err));
              }
            }}
          >
            Exchange Code
          </button>
        </div>
      </div>

      {/* Queue Private Upload */}
      <div className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h3 style={{ margin: 0, fontSize: '0.96rem' }}>Queue Resumable Private Upload</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select className="select" style={{ flex: 1, minWidth: 220 }} value={selectedVideoId} onChange={(e) => setSelectedVideoId(e.target.value)}>
            <option value="">Select local video…</option>
            {videos.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title} ({formatBytes(v.sizeBytes)})
              </option>
            ))}
          </select>
          <span className="badge badge-neutral">
            <Lock size={12} /> privacyStatus = private (Locked)
          </span>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!selectedVideoId}
            onClick={async () => {
              try {
                await api.queueYouTubePrivateUpload({ videoId: selectedVideoId });
                sound.success();
                onNotify('success', 'Private upload queued', 'Background worker will execute resumable upload');
                await load();
              } catch (err) {
                sound.error();
                onNotify('error', 'Queue failed', err instanceof Error ? err.message : String(err));
              }
            }}
          >
            <Upload size={14} /> Queue Private Upload
          </button>
        </div>
      </div>

      {/* Upload History */}
      <div className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: '0.96rem' }}>Upload History ({status?.uploads.length || 0})</h3>
        {status?.uploads.map((u) => (
          <div key={u.id} className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <strong>{u.title}</strong>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                YT ID: {u.youtubeVideoId || 'Pending'} • {formatBytes(u.bytesUploaded)} / {formatBytes(u.totalBytes)} • {formatTimestamp(u.createdAt)}
              </div>
              {u.errorMessage && <div style={{ fontSize: '0.76rem', color: 'var(--status-err)' }}>{u.errorMessage}</div>}
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span className="badge badge-ok">{u.privacyVerified ? 'Verified Private' : 'Locked Private'}</span>
              <span className="badge badge-info">{u.uploadStatus}</span>
            </div>
          </div>
        ))}
        {(!status || status.uploads.length === 0) && (
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>No YouTube private uploads yet.</div>
        )}
      </div>

      <ConfirmModal
        open={disconnectOpen}
        title="Disconnect YouTube OAuth?"
        description="Removes stored encrypted Google OAuth refresh and access tokens."
        confirmLabel="Disconnect"
        onConfirm={async () => {
          setDisconnectOpen(false);
          await api.disconnectYouTube(true);
          onNotify('info', 'YouTube OAuth disconnected');
          await load();
        }}
        onCancel={() => setDisconnectOpen(false)}
      />
    </div>
  );
};
