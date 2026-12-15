import React, { useEffect, useState } from 'react';
import { Users, UserPlus, Trash2, ShieldAlert } from 'lucide-react';
import { api } from '../api/client';
import { sound } from '../utils/sound';
import { ConfirmModal } from '../components/ConfirmModal';

interface PartnersPageProps {
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

/**
 * Chapter 22 & BR-005: Exact 4-partner whitelist. Zero individual partner revenue dashboards.
 */
export const PartnersPage: React.FC<PartnersPageProps> = ({ onNotify }) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getPartners>> | null>(null);
  const [tgId, setTgId] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

  const load = async () => {
    try {
      setData(await api.getPartners());
    } catch (err) {
      onNotify('error', 'Failed to load partners', err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.addPartner({ telegramUserId: Number(tgId), telegramUsername: username, displayName });
      setTgId('');
      setUsername('');
      setDisplayName('');
      sound.success();
      onNotify('success', 'Authorized partner added');
      await load();
    } catch (err) {
      sound.error();
      onNotify('error', 'Partner rejected', err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-gap)' }}>
      <div className="glass-card animate-enter" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="icon-pill-sm" style={{ background: 'rgba(16,185,129,0.16)', color: '#059669' }}>
              <Users size={15} />
            </span>
            Partner Whitelist ({data?.activeCount ?? 0} / {data?.maxActive ?? 4} Active)
          </h2>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>
            Only these 4 whitelisted Telegram User IDs can trigger automation in the Private Partner Group. Revenue remains combined team-only.
          </div>
        </div>
        {(data?.activeCount ?? 0) >= 4 && (
          <span className="badge badge-warn">
            <ShieldAlert size={12} /> 4-Partner Limit Reached
          </span>
        )}
      </div>

      <form className="glass-card animate-enter" onSubmit={handleAdd} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="grid-metrics">
          <input className="input" type="number" placeholder="Telegram User ID *" value={tgId} onChange={(e) => setTgId(e.target.value)} required />
          <input className="input" placeholder="Display Name *" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
          <input className="input" placeholder="@username (optional)" value={username} onChange={(e) => setUsername(e.target.value)} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary" disabled={(data?.activeCount ?? 0) >= 4}>
            <UserPlus size={14} /> Add Authorized Partner
          </button>
        </div>
      </form>

      <div className="grid-two">
        {data?.partners.map((p) => (
          <div key={p.id} className="glass-card animate-enter" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 700 }}>
                {p.displayName} <span className={`badge ${p.status === 'active' ? 'badge-ok' : 'badge-neutral'}`}>{p.status}</span>
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 3 }}>
                TG ID: <code>{p.telegramUserId}</code> {p.telegramUsername ? `(@${p.telegramUsername})` : ''} • Submissions: {p.submissionCount}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  try {
                    await api.updatePartner(p.id, { status: p.status === 'active' ? 'inactive' : 'active' });
                    sound.tap();
                    await load();
                  } catch (err) {
                    sound.error();
                    onNotify('error', 'Update blocked', err instanceof Error ? err.message : String(err));
                  }
                }}
              >
                {p.status === 'active' ? 'Deactivate' : 'Activate'}
              </button>
              <button type="button" className="btn btn-danger" onClick={() => setDeleteTarget({ id: p.id, name: p.displayName })}>
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Remove Partner "${deleteTarget?.name}"?`}
        description="They will immediately lose authorization to submit links in the Private Partner Group."
        confirmLabel="Remove Partner"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await api.deletePartner(deleteTarget.id, true);
          setDeleteTarget(null);
          onNotify('info', 'Partner removed');
          await load();
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
