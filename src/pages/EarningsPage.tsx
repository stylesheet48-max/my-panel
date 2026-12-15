import React, { useEffect, useState } from 'react';
import { Wallet, RefreshCw, Info } from 'lucide-react';
import { api } from '../api/client';

/**
 * BR-002 & BR-006: Combined team earnings ONLY. Never equates raw clicks with valid views or revenue.
 */
export const EarningsPage: React.FC = () => {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getOverview>>['earnings'] | null>(null);

  const load = async () => {
    const ov = await api.getOverview();
    setData(ov.earnings);
  };

  useEffect(() => {
    void load();
  }, []);

  if (!data) return <div className="glass-card">Loading combined team earnings…</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-gap)' }}>
      <div className="glass-card animate-enter" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Wallet size={18} color="#059669" /> Combined Team Earnings Analytics
          </h2>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>
            Central Monetization Account: <strong>{data.centralAccountProvider}</strong> (Individual partner revenue dashboards are excluded by design)
          </div>
        </div>
        <button type="button" className="btn" onClick={() => void load()}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div className="grid-dashboard-cards">
        <div className="glass-card animate-enter" style={{ borderTop: '3px solid #10b981' }}>
          <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)' }}>ACCOUNT BALANCE</div>
          <div style={{ fontSize: '1.12rem', fontWeight: 700, marginTop: 6 }}>
            {data.combinedBalanceUsd !== null ? `$${data.combinedBalanceUsd.toFixed(2)}` : 'Not Available'}
          </div>
        </div>
        <div className="glass-card animate-enter" style={{ borderTop: '3px solid #ec4899' }}>
          <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)' }}>COMBINED REVENUE</div>
          <div style={{ fontSize: '1.12rem', fontWeight: 700, marginTop: 6 }}>
            {data.combinedRevenueUsd !== null ? `$${data.combinedRevenueUsd.toFixed(2)}` : 'Not Available'}
          </div>
        </div>
        <div className="glass-card animate-enter" style={{ borderTop: '3px solid #8b5cf6' }}>
          <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)' }}>RAW CLICKS</div>
          <div style={{ fontSize: '1.12rem', fontWeight: 700, marginTop: 6 }}>
            {data.totalRawClicks !== null ? data.totalRawClicks : 'Not Available'}
          </div>
        </div>
        <div className="glass-card animate-enter" style={{ borderTop: '3px solid #06b6d4' }}>
          <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)' }}>VALID MONETIZED VIEWS</div>
          <div style={{ fontSize: '1.12rem', fontWeight: 700, marginTop: 6 }}>
            {data.totalValidMonetizedViews !== null ? data.totalValidMonetizedViews : 'Not Available'}
          </div>
        </div>
      </div>

      <div className="glass-card animate-enter" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <Info size={18} color="var(--accent)" />
        <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          {data.availabilityMessage} • Active Short Links: <strong>{data.totalMonetizedLinks}</strong> • Paid Withdrawals Logged:{' '}
          <strong>${data.totalPaidWithdrawalsUsd.toFixed(2)}</strong>
        </div>
      </div>
    </div>
  );
};
