import { fetchJson, stripHtml, extractApplyEmail, toIso, truncate } from '../util.js';

// Docs: https://remotive.com/api-documentation  (please keep to a few requests per day)
export default {
  name: 'remotive',
  label: 'Remotive',
  site: 'https://remotive.com',
  async fetch() {
    const data = await fetchJson('https://remotive.com/api/remote-jobs?limit=500');
    return (data.jobs || []).map((j) => ({
      source: 'remotive',
      sourceId: String(j.id),
      title: j.title,
      company: j.company_name,
      logo: j.company_logo || j.company_logo_url || '',
      url: j.url,
      applyEmail: extractApplyEmail(j.description),
      location: j.candidate_required_location || 'Worldwide',
      tags: [j.category, ...(j.tags || [])].filter(Boolean),
      jobType: (j.job_type || '').replace(/_/g, ' '),
      salary: j.salary || '',
      description: truncate(stripHtml(j.description)),
      postedAt: toIso(j.publication_date),
    }));
  },
};
