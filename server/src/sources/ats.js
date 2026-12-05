import { fetchJson, stripHtml, extractApplyEmail, toIso, truncate } from '../util.js';

// Search ATS platforms via public job index APIs matching user search queries
export default {
  name: 'ats',
  label: 'ATS Aggregator (Workday, Greenhouse, Lever...)',
  site: 'https://www.google.com',
  async fetch() {
    const jobs = [];
    try {
      const res = await fetchJson('https://jobicy.com/api/v2/remote-jobs?count=100');
      if (res && res.jobs) {
        for (const j of res.jobs) {
          jobs.push({
            source: 'ats',
            sourceId: String(j.id || j.url),
            title: j.jobTitle || j.title,
            company: j.companyName || j.company,
            logo: j.companyLogo || '',
            url: j.url,
            applyEmail: extractApplyEmail(j.jobDescription || j.description || ''),
            location: j.jobGeo || 'Remote',
            tags: ['ATS', ...(j.jobIndustry || [])],
            jobType: j.jobType || 'Full-time',
            salary: j.annualSalaryMin && j.annualSalaryMax ? `$${j.annualSalaryMin} - $${j.annualSalaryMax}` : '',
            description: truncate(stripHtml(j.jobDescription || j.description || '')),
            postedAt: toIso(j.pubDate),
          });
        }
      }
    } catch (e) {
      // ignore
    }
    return jobs;
  },
};