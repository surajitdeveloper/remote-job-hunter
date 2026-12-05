import { fetchJson, stripHtml, extractApplyEmail, toIso, truncate, formatSalary } from '../util.js';

// Public feed: https://remoteok.com/api  (terms ask you to link back to Remote OK — the UI links every job to its source)
export default {
  name: 'remoteok',
  label: 'Remote OK',
  site: 'https://remoteok.com',
  async fetch() {
    const data = await fetchJson('https://remoteok.com/api');
    return (Array.isArray(data) ? data : [])
      .filter((j) => j && j.id && j.position)
      .map((j) => ({
        source: 'remoteok',
        sourceId: String(j.id),
        title: j.position,
        company: j.company,
        logo: j.company_logo || j.logo || '',
        url: j.url || `https://remoteok.com/remote-jobs/${j.id}`,
        applyUrl: j.apply_url || '',
        applyEmail: extractApplyEmail(j.description),
        location: j.location || 'Worldwide',
        tags: j.tags || [],
        jobType: '',
        salary: formatSalary(j.salary_min, j.salary_max, 'USD'),
        salaryMin: Number(j.salary_min) || null,
        salaryMax: Number(j.salary_max) || null,
        description: truncate(stripHtml(j.description)),
        postedAt: toIso(j.date || j.epoch),
      }));
  },
};
