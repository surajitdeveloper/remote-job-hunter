import { useEffect } from 'react';
import { timeAgo } from './api.js';

export default function ActivityView({ meta, loadMeta }) {
  useEffect(() => {
    loadMeta();
  }, [loadMeta]);
  if (!meta) return null;
  return (
    <div className="activity">
      <section className="card">
        <h3>Job boards</h3>
        <table className="table">
          <thead>
            <tr><th>Board</th><th>Last result</th><th>When</th></tr>
          </thead>
          <tbody>
            {meta.sources.map((s) => {
              const st = meta.sourceStats?.[s.name];
              return (
                <tr key={s.name}>
                  <td><a href={s.site} target="_blank" rel="noreferrer">{s.label}</a></td>
                  <td>{!st ? <span className="muted">not fetched yet</span> : st.ok ? `${st.count} jobs (${st.added} new)` : <span className="err-text">{st.error}</span>}</td>
                  <td className="muted">{st ? timeAgo(st.at) : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {meta.lastAutomationSummary && (
          <p className="small muted">
            Last AI run {timeAgo(meta.lastAutomation)}: scored {meta.lastAutomationSummary.scored}, drafted {meta.lastAutomationSummary.drafted}, sent {meta.lastAutomationSummary.sent}, low match {meta.lastAutomationSummary.lowMatch}, errors {meta.lastAutomationSummary.errors}
          </p>
        )}
      </section>
      <section className="card">
        <h3>Log</h3>
        <ul className="log">
          {(meta.log || []).map((l, i) => (
            <li key={i} className={`lvl-${l.level}`}>
              <span className="muted small">{new Date(l.at).toLocaleString()}</span> {l.message}
            </li>
          ))}
          {!meta.log?.length && <li className="muted">Nothing yet.</li>}
        </ul>
      </section>
    </div>
  );
}
