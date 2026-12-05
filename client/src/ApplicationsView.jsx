import { useEffect, useState } from 'react';
import { api, timeAgo } from './api.js';
import { StatusPill } from './JobsView.jsx';

const GROUPS = [
  ['ready', 'Ready to send by email'],
  ['manual', 'Apply on the website (letter ready to paste)'],
  ['failed', 'Send failed'],
  ['sent', 'Sent by Email'],
  ['applied', 'Applied manually'],
  ['scored', 'Scored only'],
  ['low_match', 'Low match (skipped)'],
  ['dismissed', 'Dismissed'],
];

export default function ApplicationsView({ notify, version, reload, loadMeta }) {
  const [apps, setApps] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [showLow, setShowLow] = useState(false);

  useEffect(() => {
    api.applications().then(setApps).catch((e) => notify(e.message, 'err'));
  }, [version, notify]);

  const after = () => {
    reload();
    loadMeta();
  };

  if (!apps.length)
    return (
      <div className="empty">
        <p>No applications yet.</p>
        <p className="muted small">Open a job and click <b>Draft application</b>, or press <b>Run AI match</b> to let the AI pick and draft the best matches.</p>
      </div>
    );

  return (
    <div className="apps">
      <label className="check right"><input type="checkbox" checked={showLow} onChange={(e) => setShowLow(e.target.checked)} /> Show low-match & dismissed</label>
      {GROUPS.filter(([s]) => showLow || !['low_match', 'dismissed'].includes(s)).map(([status, title]) => {
        const items = apps.filter((a) => a.status === status);
        if (!items.length) return null;
        return (
          <section key={status} className="app-group">
            <h3>{title} <span className="muted">({items.length})</span></h3>
            {items.map((a) => (
              <AppRow key={a.jobId} app={a} open={openId === a.jobId} onToggle={() => setOpenId(openId === a.jobId ? null : a.jobId)} notify={notify} onChange={after} />
            ))}
          </section>
        );
      })}
    </div>
  );
}

function AppRow({ app, open, onToggle, notify, onChange }) {
  const [form, setForm] = useState({ to: app.to || '', subject: app.subject || '', body: app.body || '' });
  const [busy, setBusy] = useState('');
  useEffect(() => setForm({ to: app.to || '', subject: app.subject || '', body: app.body || '' }), [app.updatedAt]);

  const dirty = form.to !== (app.to || '') || form.subject !== (app.subject || '') || form.body !== (app.body || '');

  const run = async (kind, fn, okMsg) => {
    setBusy(kind);
    try {
      await fn();
      if (okMsg) notify(okMsg);
      onChange();
    } catch (e) {
      notify(e.message, 'err');
    } finally {
      setBusy('');
    }
  };

  const save = () => api.updateApplication(app.jobId, form);
  const send = () =>
    run('send', async () => {
      if (dirty) await save();
      await api.sendApplication(app.jobId);
    }, `Sent to ${form.to}`);
  const copy = async () => {
    await navigator.clipboard.writeText(`${form.subject}\n\n${form.body}`);
    notify('Copied letter to clipboard');
  };

  return (
    <div className={open ? 'app-row open' : 'app-row'}>
      <div className="app-summary" onClick={onToggle}>
        <div>
          <b>{app.job?.title}</b> <span className="muted">· {app.job?.company}</span>
          <div className="muted small">
            {app.score !== undefined && `AI fit ${app.score} · `}
            {app.sentAt ? `sent ${timeAgo(app.sentAt)} to ${app.to}` : `updated ${timeAgo(app.updatedAt)}`}
            {app.error && <span className="err-text"> · {app.error}</span>}
          </div>
        </div>
        <StatusPill status={app.status} />
      </div>

      {open && (
        <div className="app-editor">
          {app.body ? (
            <>
              <label>
                To
                <input value={form.to} placeholder="No apply email found — apply on the website" onChange={(e) => setForm({ ...form, to: e.target.value })} disabled={app.status === 'sent'} />
              </label>
              <label>
                Subject
                <input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} disabled={app.status === 'sent'} />
              </label>
              <label>
                Message <span className="muted small">(your CV is attached automatically)</span>
                <textarea rows={12} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} disabled={app.status === 'sent'} />
              </label>
            </>
          ) : (
            <p className="muted small">No draft yet. Open the job in the Jobs tab and click “Draft application”.</p>
          )}
          <div className="row gap wrap">
            <a className="btn" href={app.job?.url} target="_blank" rel="noreferrer">Open posting ↗</a>
            {app.body && <button onClick={copy}>Copy letter</button>}
            {dirty && <button onClick={() => run('save', save, 'Saved')} disabled={!!busy}>Save</button>}
            {app.body && app.status !== 'sent' && (
              <button className="primary" onClick={send} disabled={!!busy || !form.to}>{busy === 'send' ? 'Sending…' : '✉ Send by Email'}</button>
            )}
            {!['sent', 'applied'].includes(app.status) && (
              <button onClick={() => run('applied', () => api.updateApplication(app.jobId, { status: 'applied' }), 'Marked as applied')}>Mark applied</button>
            )}
            {app.status !== 'dismissed' && app.status !== 'sent' && (
              <button className="ghost" onClick={() => run('dismiss', () => api.updateApplication(app.jobId, { status: 'dismissed' }))}>Dismiss</button>
            )}
            <button className="ghost danger" onClick={() => run('del', () => api.deleteApplication(app.jobId))} title="Forget this record (the AI may process the job again)">Delete</button>
          </div>
        </div>
      )}
    </div>
  );
}
