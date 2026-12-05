import { SOURCES } from './sources/index.js';
import { getJobs, saveJobs, updateMeta, addLog, getApplications } from './store.js';
import { getSettings } from './settings.js';
import { dedupeKey } from './util.js';

let running = false;
export const isFetching = () => running;

/** Pull every enabled board, merge + dedupe into the store. Returns the newly seen jobs. */
export async function fetchAllJobs() {
  if (running) throw new Error('A fetch is already running');
  running = true;
  const started = Date.now();
  try {
    const settings = getSettings();
    const enabled = SOURCES.filter((s) => settings.sources[s.name] !== false);
    const results = await Promise.allSettled(enabled.map((s) => s.fetch()));

    const existing = getJobs();
    const byId = new Map(existing.map((j) => [j.id, j]));
    const byKey = new Map(existing.map((j) => [dedupeKey(j.title, j.company), j]));
    const now = new Date().toISOString();
    const sourceStats = {};
    const newJobs = [];

    results.forEach((r, i) => {
      const src = enabled[i];
      if (r.status === 'rejected') {
        sourceStats[src.name] = { ok: false, error: String(r.reason?.message || r.reason), at: now };
        addLog(`${src.label}: ${r.reason?.message || r.reason}`, 'warn');
        return;
      }
      let added = 0;
      for (const raw of r.value) {
        if (!raw.title || !raw.url) continue;
        const id = `${raw.source}:${raw.sourceId}`;
        const key = dedupeKey(raw.title, raw.company);
        if (byId.has(id)) {
          Object.assign(byId.get(id), { ...raw, id, lastSeenAt: now, fetchedAt: byId.get(id).fetchedAt });
          continue;
        }
        const dup = byKey.get(key);
        if (dup) {
          dup.alsoOn = [...new Set([...(dup.alsoOn || []), raw.source])].filter((s) => s !== dup.source);
          if (!dup.applyEmail && raw.applyEmail) dup.applyEmail = raw.applyEmail;
          dup.lastSeenAt = now;
          continue;
        }
        const job = { ...raw, id, postedAt: raw.postedAt || now, fetchedAt: now, lastSeenAt: now };
        byId.set(id, job);
        byKey.set(key, job);
        newJobs.push(job);
        added++;
      }
      sourceStats[src.name] = { ok: true, count: r.value.length, added, at: now };
    });

    // Drop old jobs, but never ones you have an application record for
    const apps = getApplications();
    const cutoff = Date.now() - settings.automation.keepDays * 86400000;
    const kept = [...byId.values()].filter((j) => apps[j.id] || new Date(j.postedAt).getTime() >= cutoff);
    kept.sort((a, b) => new Date(b.postedAt) - new Date(a.postedAt));
    saveJobs(kept);

    updateMeta({ lastFetch: now, sourceStats });
    addLog(`Fetched ${enabled.length} boards in ${((Date.now() - started) / 1000).toFixed(1)}s — ${newJobs.length} new, ${kept.length} total`);
    return { newJobs, total: kept.length, sourceStats };
  } finally {
    running = false;
  }
}
