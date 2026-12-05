import { fetchJson, stripHtml, extractApplyEmail, toIso, truncate, formatSalary } from '../util.js';

// Docs: https://jobicy.com/jobs-rss-feed
export default {
  name: 'jobicy',
  label: 'Jobicy',
  site: 'https://jobicy.com',
  async fetch() {
    const data = await fetchJson('https://jobicy.com/api/v2/remote-jobs?count=100');
    return (data.jobs || []).map((j) => ({
      source: 'jobicy',
      sourceId: String(j.id),
      title: stripHtml(j.jobTitle),
      company: j.companyName,
      logo: j.companyLogo || '',
      url: j.url,
      applyEmail: extractApplyEmail(j.jobDescription),
      location: j.jobGeo || 'Anywhere',
      tags: [...[].concat(j.jobIndustry || []), ...[].concat(j.jobLevel || [])].map((t) => stripHtml(String(t))),
      jobType: [].concat(j.jobType || []).join(', '),
      salary: formatSalary(j.annualSalaryMin, j.annualSalaryMax, j.salaryCurrency),
      salaryMin: Number(j.annualSalaryMin) || null,
      salaryMax: Number(j.annualSalaryMax) || null,
      description: truncate(stripHtml(j.jobDescription || j.jobExcerpt)),
      postedAt: toIso(j.pubDate),
    }));
  },
};
