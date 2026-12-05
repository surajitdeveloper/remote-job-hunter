import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = process.env.DATA_DIR || path.resolve(__dirname, '..', 'data');
export const CV_DIR = path.join(DATA_DIR, 'cv');

fs.mkdirSync(CV_DIR, { recursive: true });

const cache = new Map();

export function readJson(name, fallback) {
  if (cache.has(name)) return cache.get(name);
  const file = path.join(DATA_DIR, name);
  let value = fallback;
  try {
    if (fs.existsSync(file)) value = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    console.error(`[store] could not read ${name}:`, err.message);
  }
  cache.set(name, value);
  return value;
}

export function writeJson(name, value) {
  cache.set(name, value);
  const file = path.join(DATA_DIR, name);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

/* ---------- typed helpers ---------- */

export const getJobs = () => readJson('jobs.json', []);
export const saveJobs = (jobs) => writeJson('jobs.json', jobs);

export const getApplications = () => readJson('applications.json', {});
export const saveApplications = (apps) => writeJson('applications.json', apps);

export function upsertApplication(jobId, patch) {
  const apps = getApplications();
  apps[jobId] = { ...(apps[jobId] || { jobId, createdAt: new Date().toISOString() }), ...patch, updatedAt: new Date().toISOString() };
  saveApplications(apps);
  return apps[jobId];
}

export const getMeta = () => readJson('meta.json', { lastFetch: null, lastAutomation: null, sourceStats: {}, log: [] });
export function updateMeta(patch) {
  const meta = { ...getMeta(), ...patch };
  writeJson('meta.json', meta);
  return meta;
}

export function addLog(message, level = 'info') {
  const meta = getMeta();
  const log = [{ at: new Date().toISOString(), level, message }, ...(meta.log || [])].slice(0, 200);
  writeJson('meta.json', { ...meta, log });
  console.log(`[${level}] ${message}`);
}
