import { chat, chatJson } from './llm.js';
import { getSettings } from './settings.js';
import { getCv } from './cv.js';
import { truncate } from './util.js';

function requireCv() {
  const cv = getCv();
  if (!cv) throw new Error('Upload your CV first (Settings → CV).');
  return cv;
}

function jobBlock(job) {
  return [
    `Title: ${job.title}`,
    `Company: ${job.company}`,
    `Location restrictions: ${job.location || 'not stated'}`,
    job.salary ? `Salary: ${job.salary}` : '',
    job.jobType ? `Type: ${job.jobType}` : '',
    job.tags?.length ? `Tags: ${job.tags.join(', ')}` : '',
    '',
    'Description:',
    truncate(job.description || '', 6000),
  ]
    .filter((l) => l !== '')
    .join('\n');
}

/** LLM fit score with reasons. */
export async function scoreJob(job) {
  const cv = requireCv();
  const { profile } = getSettings();
  const result = await chatJson({
    maxTokens: 600,
    system:
      'You are a strict technical recruiter. Compare a candidate CV to a remote job and judge fit honestly. ' +
      'Consider required skills, seniority, years of experience, and location/timezone restrictions ' +
      `(the candidate can work from: ${profile.regions || 'unspecified'}). If the job is restricted to a region the candidate is not in, score below 20. ` +
      'Reply with JSON only: {"score": 0-100 integer, "verdict": "strong"|"possible"|"weak", "reasons": [up to 4 short strings], "missing": [up to 4 skills/requirements the CV lacks]}',
    user: `CANDIDATE CV:\n${truncate(cv.text, 12000)}\n\n---\nJOB:\n${jobBlock(job)}`,
  });
  return {
    score: Math.max(0, Math.min(100, Math.round(Number(result.score) || 0))),
    verdict: result.verdict || '',
    reasons: [].concat(result.reasons || []).slice(0, 4),
    missing: [].concat(result.missing || []).slice(0, 4),
  };
}

/** Tailored application email (subject + plain-text body). */
export async function draftApplication(job) {
  const cv = requireCv();
  const { profile } = getSettings();
  const signature = [profile.name, profile.phone, profile.email, profile.linkedin, profile.portfolio].filter(Boolean).join('\n');
  const result = await chatJson({
    maxTokens: 900,
    system:
      'You write short, specific job application emails. Rules: 140–220 words; plain text; no placeholders like [Company] or [llm alert]; ' +
      'use ONLY facts present in the CV — never invent experience, numbers, or skills; mention 2–3 concrete CV achievements most relevant to the job; ' +
      'say the CV is attached; mention the candidate works remotely from their location and is comfortable with overlap hours if relevant; ' +
      'no clichés like "I am writing to express my interest". End with the signature exactly as given. ' +
      'Reply with JSON only: {"subject": string, "body": string}',
    user: `CV:\n${truncate(cv.text, 12000)}\n\n---\nJOB:\n${jobBlock(job)}\n\n---\nSIGNATURE:\n${signature || '(use the name from the CV)'}`,
  });
  if (!result.subject || !result.body) throw new Error('The AI did not return a subject and body');
  return { subject: String(result.subject).trim(), body: String(result.body).trim() };
}

/** Suggest profile keywords from the CV. */
export async function suggestKeywords() {
  const cv = requireCv();
  const result = await chatJson({
    maxTokens: 400,
    system:
      'Extract job-search keywords from a CV. Reply JSON only: {"keywords": [10-20 short lowercase skills, technologies and job titles a job board would use, most important first]}',
    user: truncate(cv.text, 12000),
  });
  return [].concat(result.keywords || []).map((k) => String(k).toLowerCase().trim()).filter(Boolean);
}

export async function testLlm() {
  const text = await chat({ system: 'Reply with exactly: OK', user: 'Say OK', maxTokens: 20 });
  return text.trim();
}
