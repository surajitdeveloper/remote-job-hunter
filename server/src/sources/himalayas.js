import { fetchJson, stripHtml, extractApplyEmail, toIso, truncate, formatSalary } from '../util.js';

// Docs: https://himalayas.app/api
export default {
  name: 'himalayas',
  label: 'Himalayas',
  site: 'https://himalayas.app',
  async fetch() {
    const all = [];
    const pageSize = 20;
    for (let offset = 0; offset < 200; offset += pageSize) {
      const data = await fetchJson(`https://himalayas.app/jobs/api?limit=${pageSize}&offset=${offset}`);
      const rows = data.jobs || [];
      all.push(...rows);
      if (rows.length < pageSize) break;
    }
    return all.map((j) => {
      const restrictions = [].concat(j.locationRestrictions || []).map((r) => (typeof r === 'string' ? r : r?.name)).filter(Boolean);
      return {
        source: 'himalayas',
        sourceId: j.guid || j.applicationLink || `${j.companyName}-${j.title}`,
        title: j.title,
        company: j.companyName,
        logo: j.companyLogo || '',
        url: j.applicationLink || j.guid,
        applyEmail: extractApplyEmail(j.description),
        location: restrictions.length ? restrictions.join(', ') : 'Worldwide',
        tags: [...[].concat(j.categories || []), ...[].concat(j.seniority || [])].map(String),
        jobType: j.employmentType || '',
        salary: formatSalary(j.minSalary, j.maxSalary, j.currency || j.salaryCurrency),
        salaryMin: Number(j.minSalary) || null,
        salaryMax: Number(j.maxSalary) || null,
        description: truncate(stripHtml(j.description || j.excerpt)),
        postedAt: toIso(j.pubDate),
      };
    });
  },
};
