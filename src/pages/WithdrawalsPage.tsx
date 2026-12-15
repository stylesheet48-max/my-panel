import React, { useEffect, useState } from 'react';
import { CreditCard, Plus } from 'lucide-react';
import { api } from '../api/client';
import { formatTimestamp } from '../utils/format';
import { sound } from '../utils/sound';

interface WithdrawalsPageProps {
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export const WithdrawalsPage: React.FC<WithdrawalsPageProps> = ({ onNotify }) => {
  const [withdrawals, setWithdrawals] = useState<Awaited<ReturnType<typeof api.getWithdrawals>>['withdrawals']>([]);
  const [amount, setAmount] = useState('');
  const [upiId, setUpiId] = useState('');
  const [notes, setNotes] = useState('');

  const load = async () => {
    try {
      setWithdrawals((await api.getWithdrawals()).withdrawals);
    } catch (err) {
      onNotify('error', 'Failed to load withdrawals', err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createWithdrawal({ amount: Number(amount), upiId, payoutMethod: 'UPI', notes });
      setAmount('');
      setUpiId('');
      setNotes('');
      sound.success();
      onNotify('success', 'UPI withdrawal logged');
      await load();
    } catch (err) {
      sound.error();
      onNotify('error', 'Validation failed', err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-gap)' }}>
      <form className="glass-card animate-enter" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <CreditCard size={18} color="#4f46e5" /> Withdrawal &amp; UPI Payout Ledger
        </h2>
        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
          ShrtFly supports UPI payouts from $1 minimum on its Publisher Dashboard; track central account payout requests and status here.
        </div>
        <div className="grid-metrics">
          <input className="input" type="number" step="0.01" placeholder="Amount (USD) *" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          <input className="input" placeholder="UPI VPA (e.g. team@okaxis) *" value={upiId} onChange={(e) => setUpiId(e.target.value)} required />
          <input className="input" placeholder="Reference / Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary">
            <Plus size={14} /> Log UPI Withdrawal
          </button>
        </div>
      </form>

      <div className="glass-card animate-enter" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h3 style={{ margin: 0, fontSize: '0.96rem' }}>Withdrawal History ({withdrawals.length})</h3>
        {withdrawals.map((w) => (
          <div key={w.id} className="glass-subcard" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <div>
              <strong>
                ${w.amount.toFixed(2)} ({w.payoutMethod})
              </strong>{' '}
              • {w.upiIdMasked}
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                {formatTimestamp(w.requestedAt)} {w.notes ? `• ${w.notes}` : ''}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <select
                className="select"
                style={{ width: 130 }}
                value={w.status}
                onChange={async (e) => {
                  await api.updateWithdrawal(w.id, e.target.value);
                  sound.tap();
                  await load();
                }}
              >
                <option value="PENDING">PENDING</option>
                <option value="PROCESSING">PROCESSING</option>
                <option value="PAID">PAID</option>
                <option value="REJECTED">REJECTED</option>
              </select>
            </div>
          </div>
        ))}
        {withdrawals.length === 0 && <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>No withdrawals recorded yet.</div>}
      </div>
    </div>
  );
};
