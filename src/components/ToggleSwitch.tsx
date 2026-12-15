import React from 'react';
import { sound } from '../utils/sound';

interface ToggleSwitchProps {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  label,
  description,
  checked,
  disabled = false,
  onChange,
}) => {
  return (
    <div
      className="glass-subcard"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 14,
        opacity: disabled ? 0.65 : 1,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{label}</div>
        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 2, lineHeight: 1.4 }}>
          {description}
        </div>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          sound.tap();
          onChange(!checked);
        }}
        style={{
          position: 'relative',
          width: 52,
          height: 30,
          borderRadius: 9999,
          border: '1px solid rgba(15, 23, 42, 0.12)',
          background: checked ? 'var(--accent-gradient)' : 'rgba(148, 163, 184, 0.35)',
          cursor: disabled ? 'not-allowed' : 'pointer',
          flexShrink: 0,
          padding: 3,
          transition: 'background 0.2s ease',
        }}
      >
        <span
          style={{
            display: 'block',
            width: 22,
            height: 22,
            borderRadius: '50%',
            background: '#ffffff',
            boxShadow: '0 2px 6px rgba(15, 23, 42, 0.22)',
            transform: checked ? 'translateX(22px)' : 'translateX(0)',
            transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      </button>
    </div>
  );
};
