import { useCallback, useEffect, useState } from 'react';
import { api, timeAgo } from './api.js';
import JobsView from './JobsView.jsx';
import ApplicationsView from './ApplicationsView.jsx';
import SettingsView from './SettingsView.jsx';
import ActivityView from './ActivityView.jsx';

export default function App() {
  const [tab, setTab] = useState('jobs');
  const [meta, setMeta] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [version, setVersion] = useState(0); // bump to reload lists

  const notify = useCallback((msg, kind = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const loadMeta = useCallback(() => api.meta().then(setMeta).catch(() => {}), []);
  useEffect(() => {
    loadMeta();
    const t = setInterval(loadMeta, 15000);
    return () => clearInterval(t);
  }, [loadMeta]);

  const refresh = async () => {
    setBusy(true);
    try {
      const r = await api.refresh(false);
      notify(`${r.newJobs} new jobs · ${r.total} total`);
      setVersion((v) => v + 1);
    } catch (e) {
      notify(e.message, 'err');
    } finally {
      setBusy(false);
      loadMeta();
    }
  };

  const runAuto = async () => {
    setBusy(true);
    try {
      const r = await api.runAutomation();
      notify(r.skipped || `AI scored ${r.scored}, drafted ${r.drafted}, sent ${r.sent}${r.errors ? `, ${r.errors} errors (see Activity)` : ''}`, r.errors ? 'err' : 'ok');
      setVersion((v) => v + 1);
    } catch (e) {
      notify(e.message, 'err');
    } finally {
      setBusy(false);
      loadMeta();
    }
  };

  const setupMissing = meta && (!meta.cv || !meta.llmConfigured || !meta.outlook?.connected);
  const ctx = { notify, version, reload: () => setVersion((v) => v + 1), meta, loadMeta, goTo: setTab };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo">🌍</span>
          <div>
            <h1>Remote Job Hunter</h1>
            <p className="muted small">
              {meta ? `${meta.totalJobs} jobs · updated ${meta.lastFetch ? timeAgo(meta.lastFetch) : 'never'} · ${meta.sentToday} sent today` : 'Connecting…'}
            </p>
          </div>
        </div>
        <nav className="tabs">
          {[
            ['jobs', 'Jobs'],
            ['apps', `Applications${meta?.counts ? ` (${meta.counts.ready + meta.counts.manual})` : ''}`],
            ['activity', 'Activity'],
            ['settings', 'Settings'],
          ].map(([k, label]) => (
            <button key={k} className={tab === k ? 'tab active' : 'tab'} onClick={() => setTab(k)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="actions">
          <button onClick={refresh} disabled={busy || meta?.fetching}>
            {meta?.fetching ? 'Fetching…' : '↻ Fetch jobs'}
          </button>
          <button className="primary" onClick={runAuto} disabled={busy || meta?.automating} title="Score new matching jobs with AI, draft letters, and send where allowed">
            {meta?.automating ? 'Working…' : '✦ Run AI match'}
          </button>
        </div>
      </header>

      {setupMissing && tab !== 'settings' && (
        <div className="banner">
          Finish setup to auto-apply:
          <span className={meta.cv ? 'chk ok' : 'chk'}>{meta.cv ? '✓' : '○'} CV</span>
          <span className={meta.llmConfigured ? 'chk ok' : 'chk'}>{meta.llmConfigured ? '✓' : '○'} AI key</span>
          <span className={meta.outlook?.connected ? 'chk ok' : 'chk'}>{meta.outlook?.connected ? '✓' : '○'} Outlook</span>
          <button className="link" onClick={() => setTab('settings')}>Open settings →</button>
        </div>
      )}

      <main>
        {tab === 'jobs' && <JobsView {...ctx} />}
        {tab === 'apps' && <ApplicationsView {...ctx} />}
        {tab === 'activity' && <ActivityView {...ctx} />}
        {tab === 'settings' && <SettingsView {...ctx} />}
      </main>

      {toast && <div className={`toast ${toast.kind}`}>{toast.msg}</div>}
    </div>
  );
}
