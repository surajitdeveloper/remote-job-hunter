import { fetchJson, stripHtml, extractApplyEmail, toIso, truncate } from '../util.js';

// Docs: https://www.arbeitnow.com/blog/job-board-api
export default {
  name: 'arbeitnow',
  label: 'Arbeitnow',
  site: 'https://www.arbeitnow.com',
  async fetch() {
    const jobs = [];
    for (let page = 1; page <= 3; page++) {
      const data = await fetchJson(`https://www.arbeitnow.com/api/job-board-api?page=${page}`);
      const rows = data.data || [];
      jobs.push(...rows.filter((j) => j.remote));
      if (!data.links?.next || !rows.length) break;
    }
    return jobs.map((j) => ({
      source: 'arbeitnow',
      sourceId: j.slug,
      title: j.title,
      company: j.company_name,
      logo: '',
      url: j.url,
      applyEmail: extractApplyEmail(j.description),
      location: j.location ? `Remote (${j.location})` : 'Remote',
      tags: [...(j.tags || []), ...(j.job_types || [])],
      jobType: (j.job_types || []).join(', '),
      salary: '',
      description: truncate(stripHtml(j.description)),
      postedAt: toIso(j.created_at),
    }));
  },
};
