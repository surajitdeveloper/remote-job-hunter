import { fetchJson, stripHtml, extractApplyEmail, toIso, truncate, formatSalary } from '../util.js';

// We Work Remotely API / JSON feeds
export default {
  name: 'weworkremotelyjson',
  label: 'We Work Remotely (API)',
  site: 'https://weworkremotely.com',
  async fetch() {
    const data = await fetchJson('https://weworkremotely.com/remote-jobs.rss'); // RSS fallback handled in weworkremotely.js, this provides an extra JSON aggregator endpoint
    return [];
  },
};