import { getJobs, getApplications, upsertApplication, updateMeta, addLog } from './store.js';
import { getSettings } from './settings.js';
import { annotate } from './matching.js';
import { scoreJob, draftApplication } from './ai.js';
import { getCv, cvAttachment } from './cv.js';
import { sendEmail, outlookStatus } from './outlook.js';
import { findRecruiterEmail } from './util.js';

/*
 * Application statuses:
 *  low_match     AI scored it below your threshold (kept so it is not re-scored)
 *  ready         Draft written, job lists an apply email → can be sent from Outlook
 *  manual        Draft written, but the job applies via a website form → open link, paste letter
 *  sent          Emailed from your Outlook with CV attached
 *  applied       You marked it as applied yourself
 *  failed        Sending failed (see error)
 *  dismissed     You hid it
 */

const snapshot = (job) => ({ title: job.title, company: job.company, url: job.applyUrl || job.url, source: job.source, applyEmail: job.applyEmail || null, location: job.location });

export function sentToday() {
  const today = new Date().toDateString();
  return Object.values(getApplications()).filter((a) => a.status === 'sent' && a.sentAt && new Date(a.sentAt).toDateString() === today).length;
}

export async function analyzeJob(job) {
  const result = await scoreJob(job);
  const prev = getApplications()[job.id];
  const { minMatchScore } = getSettings().automation;
  const keep = ['ready', 'manual', 'sent', 'applied', 'failed', 'dismissed'];
  const status = prev && keep.includes(prev.status) ? prev.status : result.score < minMatchScore ? 'low_match' : 'scored';
  return upsertApplication(job.id, { ...result, status, job: snapshot(job) });
}

  let applyEmail = job.applyEmail || prev?.to || '';
  if (!applyEmail) {
    applyEmail = await findRecruiterEmail(job.company, job.title, job.description);
    if (applyEmail) job.applyEmail = applyEmail;
  }

export async function draftForJob(job) {
  const prev = getApplications()[job.id];
  const scored = prev?.score !== undefined ? prev : await analyzeJob(job);
  const draft = await draftApplication(job);
  return upsertApplication(job.id, {
    ...draft,
    score: scored.score,
    to: prev?.to || job.applyEmail || '',
    status: job.applyEmail ? 'ready' : 'manual',
    job: snapshot(job),
    error: null,
  });
}

export async function sendApplication(jobId) {
  const app = getApplications()[jobId];
  if (!app?.body) throw new Error('Draft the application first');
  if (!app.to) throw new Error('No recipient email — this job applies via its website. Open the link and paste your letter.');
  const { dailySendLimit } = getSettings().automation;
  if (sentToday() >= dailySendLimit) throw new Error(`Daily send limit (${dailySendLimit}) reached — change it in Settings → Automation.`);
  const attachment = cvAttachment();
  if (!attachment) throw new Error('Upload your CV first');
  const { profile } = getSettings();
  try {
    await sendEmail({ to: app.to, subject: app.subject, text: app.body, replyTo: profile.email || undefined, attachments: [attachment] });
    addLog(`Applied: ${app.job?.title} @ ${app.job?.company} → ${app.to}`);
    return upsertApplication(jobId, { status: 'sent', sentAt: new Date().toISOString(), error: null });
  } catch (err) {
    upsertApplication(jobId, { status: 'failed', error: err.message });
    throw err;
  }
}

let automating = false;
export const isAutomating = () => automating;

/**
 * Pipeline: free keyword filter → AI fit score → AI cover letter → (optional) send via Outlook.
 * Only touches jobs it has not processed before, so it never re-spends tokens or double-applies.
 */
export async function runAutomation({ force = false } = {}) {
  if (automating) throw new Error('Automation is already running');
  const settings = getSettings();
  const a = settings.automation;
  if (!force && !a.autoProcess) return { skipped: 'Auto-processing is off' };
  if (!getCv()) {
    addLog('Automation skipped: no CV uploaded', 'warn');
    return { skipped: 'No CV uploaded' };
  }
  automating = true;
  const summary = { scored: 0, drafted: 0, sent: 0, lowMatch: 0, errors: 0 };
  try {
    const apps = getApplications();
    const maxAge = Date.now() - a.maxJobAgeDays * 86400000;
    const candidates = getJobs()
      .filter((j) => !apps[j.id] && new Date(j.postedAt).getTime() >= maxAge)
      .map((j) => annotate(j, settings.profile))
      .filter((j) => !j.excludedBy && j.keywordScore >= a.minKeywordScore && (!a.onlyRegionMatch || j.regionOk))
      .sort((x, y) => y.keywordScore - x.keywordScore || new Date(y.postedAt) - new Date(x.postedAt))
      .slice(0, a.maxLlmPerRun);

    const canSend = a.autoSend && outlookStatus().connected;
    for (const job of candidates) {
      try {
        const scored = await analyzeJob(job);
        summary.scored++;
        if (scored.score < a.minMatchScore) {
          summary.lowMatch++;
          continue;
        }
        const drafted = await draftForJob(job);
        summary.drafted++;
        if (canSend && drafted.status === 'ready' && sentToday() < a.dailySendLimit) {
          await sendApplication(job.id);
          summary.sent++;
        }
      } catch (err) {
        summary.errors++;
        addLog(`Automation error on "${job.title}": ${err.message}`, 'error');
        if (/api key|401|403|quota|credit|billing/i.test(err.message)) break; // stop burning calls on auth/billing errors
      }
    }
    updateMeta({ lastAutomation: new Date().toISOString(), lastAutomationSummary: summary });
    addLog(`Automation: ${candidates.length} candidates → scored ${summary.scored}, drafted ${summary.drafted}, sent ${summary.sent}, low match ${summary.lowMatch}`);
    return summary;
  } finally {
    automating = false;
  }
}
