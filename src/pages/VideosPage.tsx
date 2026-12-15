import React, { useEffect, useState } from 'react';
import { Film, Upload, Trash2, Youtube, RefreshCw } from 'lucide-react';
import { api, getApiBaseUrl } from '../api/client';
import { formatBytes, formatTimestamp } from '../utils/format';
import { sound } from '../utils/sound';
import { ConfirmModal } from '../components/ConfirmModal';

interface VideosPageProps {
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export const VideosPage: React.FC<VideosPageProps> = ({ onNotify }) => {
  const [videos, setVideos] = useState<Awaited<ReturnType<typeof api.getVideos>>['videos']>([]);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<{ id: string; title: string } | null>(null);

  const load = async () => {
    try {
      setVideos((await api.getVideos()).videos);
    } catch (err) {
      onNotify('error', 'Failed to load videos', err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('title', title || file.name);
      fd.append('description', desc);
      fd.append('video', file);
      await api.uploadVideo(fd);
      sound.success();
      setTitle('');
      setDesc('');
      setFile(null);
      onNotify('success', 'Video uploaded to local storage');
      await load();
    } catch (err) {
      sound.error();
      onNotify('error', 'Upload failed', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-gap)' }}>
      <form className="glass-card animate-enter" onSubmit={handleUpload} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="icon-pill-sm" style={{ background: 'rgba(168,85,247,0.16)', color: '#9333ea' }}>
              <Film size={15} />
            </span>
            Video Manager ({videos.length})
          </h2>
          <button type="button" className="btn" onClick={() => void load()}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>

        <div className="grid-metrics">
          <input className="input" placeholder="Video title *" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <input className="input" placeholder="Description (optional)" value={desc} onChange={(e) => setDesc(e.target.value)} />
          <input className="input" type="file" accept="video/mp4,video/webm,video/quicktime,video/x-matroska" onChange={(e) => setFile(e.target.files?.[0] || null)} required />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary" disabled={busy || !file}>
            <Upload size={14} /> {busy ? 'Uploading…' : 'Upload Local Video'}
          </button>
        </div>
      </form>

      {previewId && (
        <div className="glass-card animate-enter">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong>HTTP Range Stream Preview</strong>
            <button type="button" className="btn" onClick={() => setPreviewId(null)}>Close Preview</button>
          </div>
          <video controls style={{ width: '100%', maxHeight: 320, borderRadius: 12 }} src={`${getApiBaseUrl()}/api/stream/${encodeURIComponent(previewId)}`} />
        </div>
      )}

      {videos.length === 0 ? (
        <div className="glass-card animate-enter" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span className="icon-pill" style={{ background: 'rgba(168,85,247,0.15)', color: '#9333ea' }}>
            <Film size={16} />
          </span>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
            No local videos uploaded yet. Upload an `.mp4` / `.webm` above to preview, stream, or archive privately on YouTube.
          </div>
        </div>
      ) : (
        <div className="grid-two">
          {videos.map((v) => (
            <div key={v.id} className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <div style={{ fontWeight: 700 }}>{v.title}</div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    {formatBytes(v.sizeBytes)} • {v.mimeType} • Duration: {v.durationSec ? `${v.durationSec}s` : 'Not Available'}
                  </div>
                </div>
                <span className="badge badge-neutral">{formatTimestamp(v.createdAt)}</span>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <button type="button" className="btn" onClick={() => setPreviewId(v.id)}>Stream Preview</button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={async () => {
                    try {
                      await api.queueYouTubePrivateUpload({ videoId: v.id, title: v.title, description: v.description });
                      sound.success();
                      onNotify('success', 'Queued YouTube Private Upload', 'privacyStatus: private enforced');
                    } catch (err) {
                      sound.error();
                      onNotify('error', 'Queue failed', err instanceof Error ? err.message : String(err));
                    }
                  }}
                >
                  <Youtube size={14} /> Upload Private to YT
                </button>
                <button type="button" className="btn btn-danger" onClick={() => setDeleteId({ id: v.id, title: v.title })}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteId)}
        title={`Delete "${deleteId?.title}"?`}
        description="This permanently removes the video file from local Termux storage."
        confirmLabel="Delete Video"
        onConfirm={async () => {
          if (!deleteId) return;
          await api.deleteVideo(deleteId.id, true);
          setDeleteId(null);
          if (previewId === deleteId.id) setPreviewId(null);
          onNotify('info', 'Video deleted');
          await load();
        }}
        onCancel={() => setDeleteId(null)}
      />
    </div>
  );
};
