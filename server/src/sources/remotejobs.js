import { fetchJson, stripHtml, extractApplyEmail, toIso, truncate } from '../util.js';

export default {
  name: 'remotejobs',
  label: 'Remote.co Feed',
  site: 'https://remote.co',
  async fetch() {
    const data = await fetchJson('https://remote.co/api/remote-jobs');
    const rows = data.jobs || data || [];
    return rows.map((j) => ({
      source: 'remotejobs',
      sourceId: String(j.id || j.url),
      title: j.title,
      company: j.company_name || j.company,
      logo: j.company_logo || '',
      url: j.url,
      applyEmail: extractApplyEmail(j.description),
      location: j.location || 'Remote',
      tags: j.tags || ['Remote'],
      jobType: j.job_type || 'Full-time',
      salary: j.salary || '',
      description: truncate(stripHtml(j.description || '')),
      postedAt: toIso(j.pub_date || j.date),
    }));
  },
};