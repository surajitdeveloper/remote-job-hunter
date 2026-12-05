import { useEffect, useRef, useState } from 'react';
import { api, timeAgo } from './api.js';

const PROVIDERS = [
  ['openai', 'OpenAI'],
  ['anthropic', 'Anthropic (Claude)'],
  ['gemini', 'Google Gemini'],
  ['groq', 'Groq'],
  ['openrouter', 'OpenRouter (any model)'],
  ['deepseek', 'DeepSeek'],
  ['mistral', 'Mistral'],
  ['together', 'Together AI'],
  ['ollama', 'Ollama (local, no key)'],
  ['custom', 'Custom OpenAI-compatible URL'],
];

export default function SettingsView({ notify, loadMeta, meta }) {
  const [s, setS] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.settings().then(setS).catch((e) => notify(e.message, 'err'));
  }, [notify]);

  if (!s) return <div className="empty muted">Loading settings…</div>;

  const field = (section, key) => ({
    value: s[section][key] ?? '',
    onChange: (e) => {
      const v = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'number' ? Number(e.target.value) : e.target.value;
      setS((prev) => ({ ...prev, [section]: { ...prev[section], [key]: v } }));
    },
    ...(typeof s[section][key] === 'boolean' ? { checked: s[section][key] } : {}),
  });

  const save = async (quiet) => {
    setSaving(true);
    try {
      const next = await api.saveSettings(s);
      setS(next);
      if (!quiet) notify('Settings saved');
      loadMeta();
      return next;
    } catch (e) {
      notify(e.message, 'err');
    } finally {
      setSaving(false);
    }
  };

  const preset = s.llmPresets?.[s.llm.provider] || {};

  return (
    <div className="settings">
      <div className="settings-bar">
        <p className="muted small">Everything is stored locally in <code>server/data/</code>. Keys never leave your machine except to the provider you choose.</p>
        <button className="primary" onClick={() => save()} disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button>
      </div>

      <section className="card">
        <h3>1 · Your profile</h3>
        <div className="grid2">
          <label>Full name<input {...field('profile', 'name')} /></label>
          <label>Email (replies go here)<input {...field('profile', 'email')} type="email" /></label>
          <label>Phone<input {...field('profile', 'phone')} /></label>
          <label>LinkedIn<input {...field('profile', 'linkedin')} placeholder="https://linkedin.com/in/…" /></label>
          <label>Portfolio / GitHub<input {...field('profile', 'portfolio')} /></label>
          <label>Regions you can work from<input {...field('profile', 'regions')} /><span className="hint">Jobs restricted to other countries are hidden. “Worldwide/Anywhere” always passes.</span></label>
        </div>
        <label>Keywords (skills & titles you want)<textarea rows={2} {...field('profile', 'keywords')} /></label>
        <label>Exclude jobs mentioning<textarea rows={2} {...field('profile', 'excludeKeywords')} /></label>
      </section>

      <CvSection notify={notify} onKeywords={(kw) => setS((p) => ({ ...p, profile: { ...p.profile, keywords: kw.join(', ') } }))} canSuggest={meta?.llmConfigured} loadMeta={loadMeta} />

      <section className="card">
        <h3>3 · AI model <span className="muted small">— any provider key works</span></h3>
        <div className="grid2">
          <label>Provider
            <select {...field('llm', 'provider')}>
              {PROVIDERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label>API key
            <input {...field('llm', 'apiKey')} type="password" placeholder={s.llm.provider === 'ollama' ? 'not needed' : 'paste your key'} autoComplete="off" />
          </label>
          <label>Model<input {...field('llm', 'model')} placeholder={preset.model || 'model name'} /><span className="hint">Leave empty for the default ({preset.model || '—'}).</span></label>
          <label>Base URL<input {...field('llm', 'baseUrl')} placeholder={preset.baseUrl || 'https://…/v1'} /><span className="hint">Only for Custom, or to override the preset.</span></label>
        </div>
        <button
          onClick={async () => {
            if (!(await save(true))) return;
            try {
              const r = await api.testLlm();
              notify(`AI replied: “${r.reply}”`);
            } catch (e) {
              notify(e.message, 'err');
            }
          }}
        >
          Save & test AI
        </button>
      </section>

      <EmailSection s={s} field={field} save={save} notify={notify} loadMeta={loadMeta} />

      <section className="card">
        <h3>5 · Automation</h3>
        <div className="grid2">
          <label>Fetch schedule (cron)<input {...field('automation', 'fetchSchedule')} /><span className="hint">Default every 6h: <code>0 */6 * * *</code></span></label>
          <label>Only jobs posted within (days)<input type="number" min="1" {...field('automation', 'maxJobAgeDays')} /></label>
          <label>Min keyword score before AI (0–100)<input type="number" min="0" max="100" {...field('automation', 'minKeywordScore')} /><span className="hint">Free pre-filter — saves AI tokens.</span></label>
          <label>Min AI fit score to apply (0–100)<input type="number" min="0" max="100" {...field('automation', 'minMatchScore')} /></label>
          <label>Max AI-scored jobs per run<input type="number" min="1" {...field('automation', 'maxLlmPerRun')} /></label>
          <label>Daily send limit<input type="number" min="0" {...field('automation', 'dailySendLimit')} /></label>
        </div>
        <label className="check"><input type="checkbox" {...field('automation', 'onlyRegionMatch')} /> Only consider jobs open to my regions</label>
        <label className="check"><input type="checkbox" {...field('automation', 'autoProcess')} /> After each scheduled fetch, AI-score new matches and draft applications</label>
        <label className="check strong">
          <input type="checkbox" {...field('automation', 'autoSend')} /> Auto-send drafted applications from Outlook (jobs that list an apply email)
        </label>
        <p className="hint">Tip: leave auto-send off for the first few runs and review drafts in Applications until you trust the letters. Jobs that apply through a website form always wait for you.</p>
      </section>

      <section className="card">
        <h3>6 · Job boards</h3>
        <div className="row wrap gap">
          {meta?.sources?.map((src) => (
            <label key={src.name} className="check">
              <input type="checkbox" {...field('sources', src.name)} checked={s.sources[src.name] !== false} /> {src.label}
            </label>
          ))}
        </div>
      </section>

      <div className="settings-bar bottom">
        <button className="primary" onClick={() => save()} disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button>
      </div>
    </div>
  );
}

function CvSection({ notify, onKeywords, canSuggest, loadMeta }) {
  const [cv, setCv] = useState(undefined);
  const [busy, setBusy] = useState('');
  const input = useRef(null);
  useEffect(() => {
    api.cv().then(setCv).catch(() => setCv(null));
  }, []);

  const upload = async (file) => {
    if (!file) return;
    setBusy('upload');
    try {
      setCv(await api.uploadCv(file));
      notify('CV uploaded and read');
      loadMeta();
    } catch (e) {
      notify(e.message, 'err');
    } finally {
      setBusy('');
      if (input.current) input.current.value = '';
    }
  };

  return (
    <section className="card">
      <h3>2 · CV</h3>
      {cv ? (
        <div className="cv-box">
          <p><b>{cv.fileName}</b> <span className="muted small">· {Math.round(cv.size / 1024)} KB · {cv.chars} characters read · uploaded {timeAgo(cv.uploadedAt)}</span></p>
          <details>
            <summary className="small">Preview extracted text</summary>
            <pre className="cv-preview">{cv.preview}…</pre>
          </details>
        </div>
      ) : (
        <p className="muted small">Upload a text-based PDF or DOCX. It's used by the AI for scoring and letters, and attached to every email.</p>
      )}
      <div className="row gap wrap">
        <input ref={input} type="file" accept=".pdf,.docx,.txt,.md" hidden onChange={(e) => upload(e.target.files[0])} />
        <button onClick={() => input.current?.click()} disabled={!!busy}>{busy === 'upload' ? 'Reading…' : cv ? 'Replace CV' : 'Upload CV'}</button>
        {cv && (
          <button
            disabled={!!busy || !canSuggest}
            title={canSuggest ? '' : 'Set up the AI model first'}
            onClick={async () => {
              setBusy('kw');
              try {
                const r = await api.cvKeywords();
                onKeywords(r.keywords);
                notify('Keywords filled from your CV — remember to Save');
              } catch (e) {
                notify(e.message, 'err');
              } finally {
                setBusy('');
              }
            }}
          >
            {busy === 'kw' ? 'Thinking…' : '✦ Fill keywords from CV'}
          </button>
        )}
        {cv && <button className="ghost danger" onClick={async () => { await api.deleteCv(); setCv(null); loadMeta(); }}>Remove</button>}
      </div>
    </section>
  );
}

function EmailSection({ s, field, save, notify, loadMeta }) {
  const [status, setStatus] = useState(null);
  const poll = useRef(null);

  const load = () => api.outlookStatus().then(setStatus).catch(() => {});
  useEffect(() => {
    load();
    return () => clearInterval(poll.current);
  }, []);

  const connect = async () => {
    if (!(await save(true))) return;
    try {
      const login = await api.outlookLogin();
      setStatus((st) => ({ ...st, login }));
      window.open(login.verificationUri, '_blank', 'noopener');
      clearInterval(poll.current);
      poll.current = setInterval(async () => {
        const st = await api.outlookStatus();
        setStatus(st);
        if (st.login?.status !== 'waiting') {
          clearInterval(poll.current);
          if (st.connected) notify(`Outlook connected: ${st.account}`);
          else if (st.login?.error) notify(st.login.error, 'err');
          loadMeta();
        }
      }, 3000);
    } catch (e) {
      notify(e.message, 'err');
    }
  };

  const login = status?.login;
  return (
    <>
      <section className="card">
        <h3>4 · Gmail Settings</h3>
        <label className="inline">Send using
          <select {...field('outlook', 'method')} onChange={(e) => { field('outlook', 'method').onChange(e); load(); }}>
            <option value="gmail">Gmail + App Password</option>
            <option value="graph">Microsoft sign-in (Outlook)</option>
            <option value="smtp">Outlook SMTP + app password</option>
          </select>
        </label>

        {s.outlook.method === 'gmail' ? (
          <>
            <div className="grid2">
              <label>Gmail address<input {...field('outlook', 'gmailUser')} type="email" placeholder="you@gmail.com" /></label>
              <label>App Password<input {...field('outlook', 'gmailPass')} type="password" autoComplete="off" /><span className="hint">Requires Google 2-Step Verification &rarr; Google Account &rarr; Security &rarr; App passwords (16-character code).</span></label>
            </div>
            <div className="row gap">
              <button className="primary" onClick={async () => { if (!(await save(true))) return; try { const r = await api.outlookTest(); notify(`Test email sent to ${r.to}`); } catch (e) { notify(e.message, 'err'); } load(); loadMeta(); }}>Save & send test email</button>
            </div>
          </>
        ) : (
          <p className="muted small">Currently configured for Outlook ({s.outlook.method === 'graph' ? 'Microsoft sign-in' : 'SMTP'}). Select Gmail above to configure Gmail.</p>
        )}
      </section>

      <section className="card">
        <h3>5 · Outlook Settings</h3>
        <label className="inline">Send using
          <select {...field('outlook', 'method')} onChange={(e) => { field('outlook', 'method').onChange(e); load(); }}>
            <option value="graph">Microsoft sign-in (recommended)</option>
            <option value="smtp">SMTP + app password</option>
            <option value="gmail">Gmail + App Password</option>
          </select>
        </label>

        {s.outlook.method === 'graph' ? (
          <>
            <div className="grid2">
              <label>Azure app Client ID<input {...field('outlook', 'clientId')} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" /><span className="hint">Free, one-time setup — steps in README.md.</span></label>
              <label>Account type
                <select {...field('outlook', 'tenant')}>
                  <option value="common">Personal or work/school</option>
                  <option value="consumers">Personal only (outlook.com / hotmail)</option>
                  <option value="organizations">Work/school only</option>
                </select>
              </label>
            </div>
            {status?.connected ? (
              <p>✅ Connected as <b>{status.account}</b></p>
            ) : login?.status === 'waiting' ? (
              <div className="device-code">
                <p>Go to <a href={login.verificationUri} target="_blank" rel="noreferrer">{login.verificationUri}</a> and enter:</p>
                <code className="big-code">{login.userCode}</code>
                <p className="muted small">Waiting for you to approve…</p>
              </div>
            ) : (
              <p className="muted small">Not connected.</p>
            )}
            <div className="row gap">
              {!status?.connected && <button className="primary" onClick={connect} disabled={!s.outlook.clientId}>Connect Outlook</button>}
              {status?.connected && <button className="ghost danger" onClick={async () => { await api.outlookLogout(); load(); loadMeta(); }}>Disconnect</button>}
              <button onClick={async () => { try { const r = await api.outlookTest(); notify(`Test email sent to ${r.to}`); } catch (e) { notify(e.message, 'err'); } }} disabled={!status?.connected}>Send test email to me</button>
            </div>
          </>
        ) : s.outlook.method === 'smtp' ? (
          <>
            <div className="grid2">
              <label>Outlook email<input {...field('outlook', 'smtpUser')} type="email" /></label>
              <label>App password<input {...field('outlook', 'smtpPass')} type="password" autoComplete="off" /><span className="hint">Needs 2-step verification → app password. Microsoft is phasing out SMTP passwords; use sign-in if this fails.</span></label>
            </div>
            <button onClick={async () => { if (!(await save(true))) return; try { const r = await api.outlookTest(); notify(`Test email sent to ${r.to}`); } catch (e) { notify(e.message, 'err'); } load(); loadMeta(); }}>Save & send test email</button>
          </>
        ) : (
          <p className="muted small">Currently configured for Gmail. Select Microsoft sign-in or SMTP above to configure Outlook.</p>
        )}
      </section>
    </>
  );
}
