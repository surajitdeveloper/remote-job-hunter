// One-off fetch from the terminal: `npm run fetch --prefix server`  (add --process to also run AI + auto-apply)
import 'dotenv/config';
import { fetchAllJobs } from './aggregator.js';
import { runAutomation } from './applier.js';

const { newJobs, total, sourceStats } = await fetchAllJobs();
console.table(Object.fromEntries(Object.entries(sourceStats).map(([k, v]) => [k, v.ok ? `${v.count} jobs (${v.added} new)` : `ERROR ${v.error}`])));
console.log(`${newJobs.length} new jobs, ${total} stored.`);
if (process.argv.includes('--process')) console.log(await runAutomation({ force: true }));
