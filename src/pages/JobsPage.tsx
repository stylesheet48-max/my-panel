import React, { useEffect, useState } from 'react';
import { Cpu, RefreshCw, RotateCcw, XCircle } from 'lucide-react';
import { api } from '../api/client';
import { formatTimestamp } from '../utils/format';
import { sound } from '../utils/sound';

interface JobsPageProps {
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

const JOB_STATES = ['', 'PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED_RETRYABLE', 'FAILED_PERMANENT', 'CANCELLED'];

export const JobsPage: React.FC<JobsPageProps> = ({ onNotify }) => {
  const [jobs, setJobs] = useState<Awaited<ReturnType<typeof api.getJobs>>['jobs']>([]);
  const [stateFilter, setStateFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async (filter = stateFilter) => {
    try {
      const res = await api.getJobs(filter);
      setJobs(res.jobs);
    } catch (err) {
      onNotify('error', 'Failed to load background jobs', err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(stateFilter);
  }, [stateFilter]);

  const badgeForState = (st: string) => {
    if (st === 'SUCCEEDED') return 'badge-ok';
    if (st === 'RUNNING' || st === 'PENDING') return 'badge-warn';
    if (st === 'CANCELLED') return 'badge-neutral';
    return 'badge-err';
  };

  const handleRetry = async (id: string) => {
    try {
      await api.retryJob(id);
      sound.success();
      onNotify('success', 'Job queued for retry');
      await load();
    } catch (err) {
      sound.error();
      onNotify('error', 'Retry failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleCancel = async (id: string) => {
    try {
      await api.cancelJob(id);
      sound.tap();
      onNotify('info', 'Job cancelled');
      await load();
    } catch (err) {
      sound.error();
      onNotify('error', 'Cancel failed', err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-gap)' }}>
      <div
        className="glass-card animate-enter"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cpu size={18} color="#0891b2" /> Background Jobs (SQLite Queue)
          </h2>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 4 }}>
            Processed asynchronously by <code>dist/worker.mjs</code> without blocking Backend HTTP requests.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            className="select"
            style={{ width: 'auto', minWidth: 160 }}
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            aria-label="Filter jobs by state"
          >
            {JOB_STATES.map((st) => (
              <option key={st || 'ALL'} value={st}>
                {st || 'All States'}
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
        </div>
      </div>

      {loading && jobs.length === 0 ? (
        <div className="glass-card">Loading jobs…</div>
      ) : jobs.length === 0 ? (
        <div className="glass-card" style={{ color: 'var(--text-secondary)' }}>
          No background jobs match the selected filter.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {jobs.map((job) => (
            <div key={job.id} className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>{job.job_type}</span>
                  <span className={`badge ${badgeForState(job.state)}`}>{job.state}</span>
                </div>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  Attempts {job.attempts}/{job.max_attempts} • {job.progress_percent}% • {formatTimestamp(job.updated_at)}
                </span>
              </div>

              {job.error_message && (
                <div className="mono-box" style={{ color: 'var(--status-err)', fontSize: '0.75rem' }}>
                  {job.error_message}
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(job.state === 'FAILED_RETRYABLE' || job.state === 'FAILED_PERMANENT' || job.state === 'CANCELLED') && (
                  <button type="button" className="btn" onClick={() => void handleRetry(job.id)}>
                    <RotateCcw size={13} /> Retry Job
                  </button>
                )}
                {(job.state === 'PENDING' || job.state === 'FAILED_RETRYABLE') && (
                  <button type="button" className="btn btn-danger" onClick={() => void handleCancel(job.id)}>
                    <XCircle size={13} /> Cancel Job
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
