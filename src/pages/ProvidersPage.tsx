import React, { useEffect, useState } from 'react';
import { Plug, Save, Activity } from 'lucide-react';
import { api } from '../api/client';
import { sound } from '../utils/sound';
import { ToggleSwitch } from '../components/ToggleSwitch';

interface ProvidersPageProps {
  onNotify: (kind: 'success' | 'error' | 'info', title: string, detail?: string) => void;
}

export const ProvidersPage: React.FC<ProvidersPageProps> = ({ onNotify }) => {
  const [providers, setProviders] = useState<Awaited<ReturnType<typeof api.getProviders>>['providers']>([]);
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('ShrtFly (Candidate Adapter)');
  const [baseUrl, setBaseUrl] = useState('https://shrtfly.com/api');
  const [apiKey, setApiKey] = useState('');
  const [dryRunMode, setDryRunMode] = useState(true);
  const [rateLimitRpm, setRateLimitRpm] = useState(30);
  const [testResult, setTestResult] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await api.getProviders();
      setProviders(res.providers);
      const active = res.providers.find((p) => p.isActive) || res.providers[0];
      if (active) {
        setSelectedId(active.id);
        setName(active.name);
        setBaseUrl(active.baseUrl);
        setDryRunMode(active.dryRunMode);
        setRateLimitRpm(active.rateLimitRpm);
      }
    } catch (err) {
      onNotify('error', 'Failed to load providers', err instanceof Error ? err.message : String(err));
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.saveProvider({
        id: selectedId || undefined,
        name,
        providerType: 'shrtfly_candidate',
        baseUrl,
        authMode: 'query_api',
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
        isActive: true,
        dryRunMode,
        rateLimitRpm,
      });
      setApiKey('');
      sound.success();
      onNotify('success', 'Monetization provider saved (AES-256-GCM encrypted)');
      await load();
    } catch (err) {
      sound.error();
      onNotify('error', 'Provider save failed', err instanceof Error ? err.message : String(err));
    }
  };

  const active = providers.find((p) => p.id === selectedId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--grid-gap)' }}>
      <form className="glass-card animate-enter" onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Plug size={18} color="#ea580c" /> API Provider Settings (Central Monetization Account)
          </h2>
          {active && (
            <span className={`badge ${active.dryRunMode ? 'badge-warn' : 'badge-ok'}`}>
              {active.dryRunMode ? 'Dry-Run Mode' : 'Live Shortening'}
            </span>
          )}
        </div>

        <div className="grid-metrics">
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Provider Name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>HTTPS Endpoint URL</label>
            <input className="input" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} required />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>
              API Key {active?.hasApiKey ? `(Saved: ${active.maskedApiKey})` : '(Optional in Dry-Run)'}
            </label>
            <input className="input" type="password" placeholder="Paste ShrtFly API key when ready" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: 4 }}>Rate Limit (Req/Min)</label>
            <input className="input" type="number" value={rateLimitRpm} onChange={(e) => setRateLimitRpm(Number(e.target.value))} />
          </div>
        </div>

        <ToggleSwitch
          label="Dry-Run Simulation Mode"
          description="ON: Generate safe simulated short links to test automation before entering a live API key. OFF: Call live provider API."
          checked={dryRunMode}
          onChange={setDryRunMode}
        />

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {selectedId && (
            <button
              type="button"
              className="btn"
              onClick={async () => {
                try {
                  const r = await api.testProvider(selectedId);
                  setTestResult(`${r.message} (${r.latencyMs}ms)`);
                  sound.success();
                } catch (err) {
                  sound.error();
                  setTestResult(err instanceof Error ? err.message : String(err));
                }
              }}
            >
              <Activity size={14} /> Test Provider
            </button>
          )}
          <button type="submit" className="btn btn-primary">
            <Save size={14} /> Save Provider Config
          </button>
        </div>

        {testResult && <div className="badge badge-info">{testResult}</div>}
      </form>
    </div>
  );
};
