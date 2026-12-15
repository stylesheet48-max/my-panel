import React from 'react';

interface RadialGaugeProps {
  label: string;
  percent: number | null;
  valueText: string;
  subText: string;
  color?: string;
}

export const RadialGauge: React.FC<RadialGaugeProps> = ({
  label,
  percent,
  valueText,
  subText,
  color = 'var(--accent)',
}) => {
  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const clamped = percent === null ? 0 : Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="glass-card interactive animate-enter gauge-card">
      <div style={{ position: 'relative', width: 58, height: 58, flexShrink: 0 }}>
        <svg width="58" height="58" viewBox="0 0 58 58" aria-hidden="true">
          <circle cx="29" cy="29" r={radius} fill="none" stroke="rgba(15, 23, 42, 0.08)" strokeWidth="5.5" />
          <circle
            cx="29"
            cy="29"
            r={radius}
            fill="none"
            stroke={percent === null ? 'rgba(148, 163, 184, 0.45)' : color}
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            transform="rotate(-90 29 29)"
            style={{ transition: 'stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1)' }}
          />
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            fontWeight: 700,
            fontSize: '0.72rem',
            color: percent === null ? 'var(--text-muted)' : 'var(--text-primary)',
          }}
        >
          {percent === null ? 'N/A' : `${Math.round(clamped)}%`}
        </div>
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
          {label}
        </div>
        <div style={{ fontSize: '0.98rem', fontWeight: 700, marginTop: 2, lineHeight: 1.2 }}>{valueText}</div>
        <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)', marginTop: 3, lineHeight: 1.35, overflowWrap: 'anywhere' }}>
          {subText}
        </div>
      </div>
    </div>
  );
};
