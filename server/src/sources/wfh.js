import { fetchJson, stripHtml, extractApplyEmail, toIso, truncate, formatSalary } from '../util.js';

export default {
  name: 'wfh',
  label: 'WFH Jobs IO',
  site: 'https://wfhjobs.io',
  async fetch() {
    const data = await fetchJson('https://wfhjobs.io/api/jobs');
    const rows = data.jobs || data || [];
    return rows.map((j) => ({
      source: 'wfh',
      sourceId: String(j.id || j.slug || j.url),
      title: j.title,
      company: j.company,
      logo: j.logo || '',
      url: j.url || j.apply_url,
      applyEmail: extractApplyEmail(j.description),
      location: j.location || 'Remote',
      tags: j.tags || [],
      jobType: j.job_type || 'Remote',
      salary: j.salary || '',
      description: truncate(stripHtml(j.description || '')),
      postedAt: toIso(j.created_at || j.date),
    }));
  },
};