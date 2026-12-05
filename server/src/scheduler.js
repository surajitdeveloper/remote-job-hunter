import cron from 'node-cron';
import { getSettings } from './settings.js';
import { fetchAllJobs, isFetching } from './aggregator.js';
import { runAutomation } from './applier.js';
import { addLog, getMeta } from './store.js';

let task = null;
let currentExpr = null;

export async function fetchAndProcess() {
  if (isFetching()) return;
  try {
    await fetchAllJobs();
    await runAutomation();
  } catch (err) {
    addLog(`Scheduled run failed: ${err.message}`, 'error');
  }
}

export function startScheduler() {
  const expr = getSettings().automation.fetchSchedule || '0 */6 * * *';
  if (expr === currentExpr && task) return;
  if (!cron.validate(expr)) {
    addLog(`Invalid schedule "${expr}" — scheduler not started`, 'error');
    return;
  }
  task?.stop();
  task = cron.schedule(expr, fetchAndProcess);
  currentExpr = expr;
  addLog(`Scheduler running: "${expr}"`);

  // First run on startup if data is stale (> 3h)
  const last = getMeta().lastFetch;
  if (!last || Date.now() - new Date(last).getTime() > 3 * 3600000) setTimeout(fetchAndProcess, 2000);
}
