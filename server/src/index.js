import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import multer from 'multer';

import { SOURCES } from './sources/index.js';
import { getJobs, getApplications, upsertApplication, saveApplications, getMeta } from './store.js';
import { getSettings, getPublicSettings, updateSettings } from './settings.js';
import { fetchAllJobs, isFetching } from './aggregator.js';
import { annotate } from './matching.js';
import { saveCv, getCv, deleteCv } from './cv.js';
import { suggestKeywords, testLlm } from './ai.js';
import { analyzeJob, draftForJob, sendApplication, runAutomation, isAutomating, sentToday } from './applier.js';
import { startDeviceLogin, deviceLoginStatus, outlookStatus, disconnectOutlook, sendEmail } from './outlook.js';
import { startScheduler } from './scheduler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors({ origin: [/^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/] }));
app.use(express.json({ limit: '1mb' }));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

const wrap = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((err) => {
    console.error(err);
    res.status(err.status || 400).json({ error: err.message || String(err) });
  });

const findJob = (id) => {
  const job = getJobs().find((j) => j.id === id);
  if (!job) throw Object.assign(new Error('Job not found'), { status: 404 });
  return job;
};

/* ---------------- jobs ---------------- */

app.get('/api/jobs', wrap((req, res) => {
  const { q = '', source = '', region = 'match', type = '', days = '', salary = '', sort = 'relevance', hide = 'handled', minScore = '' } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize) || 30));
  const { profile } = getSettings();
  const apps = getApplications();
  const terms = String(q).toLowerCase().split(/\s+/).filter(Boolean);
  const since = days ? Date.now() - Number(days) * 86400000 : 0;

  let list = getJobs().map((j) => {
    const a = annotate(j, profile);
    const ap = apps[j.id];
    return { ...a, application: ap ? { status: ap.status, score: ap.score } : null, description: undefined, snippet: (j.description || '').slice(0, 280) };
  });

  list = list.filter((j) => {
    if (source && j.source !== source && !(j.alsoOn || []).includes(source)) return false;
    if (region === 'match' && !j.regionOk) return false;
    if (region === 'worldwide' && !/worldwide|anywhere|global|international/i.test(j.location || 'worldwide')) return false;
    if (type && !String(j.jobType || '').toLowerCase().includes(type.toLowerCase())) return false;
    if (since && new Date(j.postedAt).getTime() < since) return false;
    if (salary === '1' && !j.salary) return false;
    if (minScore && j.keywordScore < Number(minScore)) return false;
    if (hide === 'handled' && j.application && ['sent', 'applied', 'dismissed', 'low_match'].includes(j.application.status)) return false;
    if (terms.length) {
      const hay = `${j.title} ${j.company} ${(j.tags || []).join(' ')} ${j.snippet} ${j.location}`.toLowerCase();
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });

  if (sort === 'newest') list.sort((a, b) => new Date(b.postedAt) - new Date(a.postedAt));
  else if (sort === 'ai') list.sort((a, b) => (b.application?.score ?? -1) - (a.application?.score ?? -1) || b.keywordScore - a.keywordScore);
  else list.sort((a, b) => b.keywordScore - a.keywordScore || new Date(b.postedAt) - new Date(a.postedAt));

  res.json({ total: list.length, page, pageSize, jobs: list.slice((page - 1) * pageSize, page * pageSize) });
}));

app.get('/api/jobs/:id', wrap((req, res) => {
  const job = findJob(req.params.id);
  res.json({ ...annotate(job, getSettings().profile), application: getApplications()[job.id] || null });
}));

app.post('/api/jobs/:id/analyze', wrap(async (req, res) => res.json(await analyzeJob(findJob(req.params.id)))));
app.post('/api/jobs/:id/draft', wrap(async (req, res) => res.json(await draftForJob(findJob(req.params.id)))));

app.post('/api/refresh', wrap(async (req, res) => {
  const result = await fetchAllJobs();
  let automation = null;
  if (req.query.process === '1') automation = await runAutomation({ force: true }).catch((e) => ({ error: e.message }));
  res.json({ newJobs: result.newJobs.length, total: result.total, sourceStats: result.sourceStats, automation });
}));

app.post('/api/automation/run', wrap(async (req, res) => res.json(await runAutomation({ force: true }))));

app.get('/api/meta', wrap((req, res) => {
  const meta = getMeta();
  const apps = Object.values(getApplications());
  const count = (s) => apps.filter((a) => a.status === s).length;
  res.json({
    ...meta,
    fetching: isFetching(),
    automating: isAutomating(),
    totalJobs: getJobs().length,
    sentToday: sentToday(),
    counts: { ready: count('ready'), manual: count('manual'), sent: count('sent'), applied: count('applied'), failed: count('failed') },
    sources: SOURCES.map((s) => ({ name: s.name, label: s.label, site: s.site })),
    cv: Boolean(getCv()),
    llmConfigured: Boolean(getSettings().llm.apiKey) || getSettings().llm.provider === 'ollama',
    outlook: outlookStatus(),
  });
}));

/* ---------------- applications ---------------- */

app.get('/api/applications', wrap((req, res) => {
  const list = Object.values(getApplications()).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  res.json(req.query.status ? list.filter((a) => a.status === req.query.status) : list);
}));

app.put('/api/applications/:id', wrap((req, res) => {
  const { subject, body, to, status } = req.body || {};
  const patch = {};
  if (subject !== undefined) patch.subject = subject;
  if (body !== undefined) patch.body = body;
  if (to !== undefined) {
    patch.to = String(to).trim();
    const cur = getApplications()[req.params.id];
    if (cur && ['ready', 'manual'].includes(cur.status)) patch.status = patch.to ? 'ready' : 'manual';
  }
  if (status && ['applied', 'dismissed', 'ready', 'manual'].includes(status)) {
    patch.status = status;
    if (status === 'applied') patch.appliedAt = new Date().toISOString();
  }
  res.json(upsertApplication(req.params.id, patch));
}));

app.post('/api/applications/:id/send', wrap(async (req, res) => res.json(await sendApplication(req.params.id))));

app.delete('/api/applications/:id', wrap((req, res) => {
  const apps = getApplications();
  delete apps[req.params.id];
  saveApplications(apps);
  res.json({ ok: true });
}));

/* ---------------- settings, CV, AI ---------------- */

app.get('/api/settings', wrap((req, res) => res.json(getPublicSettings())));
app.put('/api/settings', wrap((req, res) => {
  const out = updateSettings(req.body);
  startScheduler();
  res.json(out);
}));

app.get('/api/cv', wrap((req, res) => {
  const cv = getCv();
  res.json(cv ? { fileName: cv.fileName, size: cv.size, uploadedAt: cv.uploadedAt, preview: cv.text.slice(0, 1500), chars: cv.text.length } : null);
}));
app.post('/api/cv', upload.single('file'), wrap(async (req, res) => {
  if (!req.file) throw new Error('No file uploaded');
  const cv = await saveCv(req.file);
  res.json({ fileName: cv.fileName, size: cv.size, uploadedAt: cv.uploadedAt, preview: cv.text.slice(0, 1500), chars: cv.text.length });
}));
app.delete('/api/cv', wrap((req, res) => {
  deleteCv();
  res.json({ ok: true });
}));
app.post('/api/cv/keywords', wrap(async (req, res) => res.json({ keywords: await suggestKeywords() })));
app.post('/api/llm/test', wrap(async (req, res) => res.json({ reply: await testLlm() })));

/* ---------------- outlook ---------------- */

app.get('/api/outlook/status', wrap((req, res) => res.json({ ...outlookStatus(), login: deviceLoginStatus() })));
app.post('/api/outlook/login', wrap(async (req, res) => res.json(await startDeviceLogin())));
app.post('/api/outlook/logout', wrap((req, res) => {
  disconnectOutlook();
  res.json({ ok: true });
}));
app.post('/api/outlook/test', wrap(async (req, res) => {
  const { profile } = getSettings();
  const status = outlookStatus();
  const to = req.body?.to || profile.email || status.account;
  if (!to) throw new Error('Set your email in Settings → Profile first');
  await sendEmail({ to, subject: 'Remote Job Hunter — test email', text: 'Outlook sending works. Applications will be sent from this account.' });
  res.json({ ok: true, to });
}));

/* ---------------- client (production build) ---------------- */

const dist = path.resolve(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

const PORT = Number(process.env.PORT) || 4000;
const HOST = process.env.HOST || '127.0.0.1';
app.listen(PORT, HOST, () => {
  console.log(`Remote Job Hunter API on http://${HOST}:${PORT}`);
  if (process.env.NO_SCHEDULER !== '1') startScheduler();
});
