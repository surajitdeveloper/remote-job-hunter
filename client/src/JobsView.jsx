import { useEffect, useState } from 'react';
import { api, timeAgo } from './api.js';

const STATUS_LABEL = { ready: 'Ready to send', manual: 'Apply on site', sent: 'Sent', applied: 'Applied', failed: 'Send failed', low_match: 'Low match', scored: 'Scored', dismissed: 'Dismissed' };

export function StatusPill({ status }) {
  if (!status) return null;
  return <span className={`pill st-${status}`}>{STATUS_LABEL[status] || status}</span>;
}

function ScoreBadge({ value, label }) {
  if (value === undefined || value === null) return null;
  const cls = value >= 70 ? 'hi' : value >= 40 ? 'mid' : 'lo';
  return (
    <span className={`score ${cls}`} title={label}>
      {label === 'AI fit' ? '✦ ' : ''}
      {value}
    </span>
  );
}

export default function JobsView({ notify, version, meta, reload, goTo }) {
  const [filters, setFilters] = useState({ q: '', source: '', region: 'match', days: '14', sort: 'relevance', salary: '', hide: 'handled' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ jobs: [], total: 0, pageSize: 30 });
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);

  const set = (k) => (e) => {
    setPage(1);
    setFilters((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? (e.target.checked ? '1' : '') : e.target.value }));
  };

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => {
      api
        .jobs({ ...filters, page })
        .then(setData)
        .catch((e) => notify(e.message, 'err'))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [filters, page, version, notify]);

  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <div className="jobs-layout">
      <section className="list-pane">
        <div className="filters">
          <input className="search" placeholder="Search title, company, skill…" value={filters.q} onChange={set('q')} />
          <select value={filters.region} onChange={set('region')} title="Location restrictions">
            <option value="match">Open to my regions</option>
            <option value="worldwide">Worldwide only</option>
            <option value="any">Any location</option>
          </select>
          <select value={filters.source} onChange={set('source')}>
            <option value="">All boards</option>
            {meta?.sources?.map((s) => (
              <option key={s.name} value={s.name}>{s.label}</option>
            ))}
          </select>
          <select value={filters.days} onChange={set('days')}>
            <option value="1">Last 24h</option>
            <option value="3">Last 3 days</option>
            <option value="7">Last week</option>
            <option value="14">Last 2 weeks</option>
            <option value="">Any time</option>
          </select>
          <select value={filters.sort} onChange={set('sort')}>
            <option value="relevance">Best keyword match</option>
            <option value="ai">Best AI fit</option>
            <option value="newest">Newest</option>
          </select>
          <label className="check"><input type="checkbox" checked={filters.salary === '1'} onChange={set('salary')} /> Has salary</label>
          <label className="check"><input type="checkbox" checked={filters.hide === 'handled'} onChange={(e) => setFilters((f) => ({ ...f, hide: e.target.checked ? 'handled' : '' }))} /> Hide handled</label>
        </div>

        <p className="muted small count">{loading ? 'Loading…' : `${data.total} jobs`}</p>

        {!loading && data.total === 0 && (
          <div className="empty">
            <p>No jobs match yet.</p>
            <p className="muted small">Click <b>Fetch jobs</b>, widen the filters, or adjust your keywords and regions in Settings.</p>
          </div>
        )}

        <ul className="job-list">
          {data.jobs.map((j) => (
            <li key={j.id} className={selected === j.id ? 'job-card selected' : 'job-card'} onClick={() => setSelected(j.id)}>
              <div className="job-logo">{j.logo ? <img src={j.logo} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} /> : (j.company || '?')[0]}</div>
              <div className="job-main">
                <div className="job-title">{j.title}</div>
                <div className="muted small">
                  {j.company} · {j.location || 'Worldwide'} · {timeAgo(j.postedAt)}
                </div>
                <div className="tags">
                  {j.salary && <span className="tag money">{j.salary}</span>}
                  {j.applyEmail && <span className="tag email" title="Can be applied to by email from Outlook">✉ email apply</span>}
                  {j.matchedKeywords?.slice(0, 4).map((k) => <span key={k} className="tag kw">{k}</span>)}
                  <span className="tag src">{j.source}</span>
                </div>
              </div>
              <div className="job-side">
                <ScoreBadge value={j.keywordScore} label="Keyword match" />
                <ScoreBadge value={j.application?.score} label="AI fit" />
                <StatusPill status={j.application?.status} />
              </div>
            </li>
          ))}
        </ul>

        {pages > 1 && (
          <div className="pager">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Prev</button>
            <span className="muted small">Page {page} / {pages}</span>
            <button disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next →</button>
          </div>
        )}
      </section>

      <section className="detail-pane">
        {selected ? <JobDetail id={selected} notify={notify} onChange={reload} goTo={goTo} key={selected} /> : <div className="empty muted">Select a job to see details, AI fit and your draft application.</div>}
      </section>
    </div>
  );
}

function JobDetail({ id, notify, onChange, goTo }) {
  const [job, setJob] = useState(null);
  const [busy, setBusy] = useState('');

  const load = () => api.job(id).then(setJob).catch((e) => notify(e.message, 'err'));
  useEffect(() => {
    load();
  }, [id]);

  const act = async (kind, fn) => {
    setBusy(kind);
    try {
      await fn();
      await load();
      onChange();
    } catch (e) {
      notify(e.message, 'err');
    } finally {
      setBusy('');
    }
  };

  if (!job) return <div className="empty muted">Loading…</div>;
  const app = job.application;

  return (
    <div className="detail">
      <div className="detail-head">
        <h2>{job.title}</h2>
        <p className="muted">
          <b>{job.company}</b> · {job.location || 'Worldwide'} {job.jobType && `· ${job.jobType}`} · posted {timeAgo(job.postedAt)}
        </p>
        <div className="tags">
          {job.salary && <span className="tag money">{job.salary}</span>}
          {!job.regionOk && <span className="tag warn">Location may not include you</span>}
          {job.excludedBy && <span className="tag warn">Excluded: “{job.excludedBy}”</span>}
          {job.applyEmail && <span className="tag email">✉ {job.applyEmail}</span>}
          <span className="tag src">via {job.source}{job.alsoOn?.length ? ` + ${job.alsoOn.join(', ')}` : ''}</span>
        </div>
        <div className="row gap">
          <a className="btn" href={job.applyUrl || job.url} target="_blank" rel="noreferrer">Open posting ↗</a>
          <button onClick={() => act('analyze', () => api.analyze(id))} disabled={!!busy}>{busy === 'analyze' ? 'Scoring…' : '✦ AI fit score'}</button>
          <button className="primary" onClick={() => act('draft', () => api.draft(id))} disabled={!!busy}>{busy === 'draft' ? 'Writing…' : app?.body ? '✦ Rewrite application' : '✦ Draft application'}</button>
        </div>
      </div>

      {app?.score !== undefined && (
        <div className="card ai-card">
          <div className="row between">
            <h3>AI fit: {app.score}/100 {app.verdict && <span className="muted small">({app.verdict})</span>}</h3>
            <StatusPill status={app.status} />
          </div>
          {app.reasons?.length > 0 && <ul className="bullets">{app.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>}
          {app.missing?.length > 0 && <p className="small"><b>Gaps:</b> {app.missing.join(', ')}</p>}
          {app.body && (
            <p className="small">
              Draft ready — <button className="link" onClick={() => goTo('apps')}>review & send in Applications →</button>
            </p>
          )}
        </div>
      )}

      <div className="description">{job.description}</div>
    </div>
  );
}
