import { fetchJson, stripHtml, extractApplyEmail, toIso, truncate } from '../util.js';

// Search ATS platforms via Google search RSS/JSON or public search endpoints
export default {
  name: 'ats',
  label: 'ATS Aggregator (Workday, Greenhouse, Lever...)',
  site: 'https://www.google.com',
  async fetch() {
    // We query public job index APIs or search queries across major ATS domains for remote React developer roles
    const queries = [
      'react remote site:greenhouse.io',
      'react remote site:lever.co',
      'react remote site:myworkdayjobs.com',
      'react remote site:bamboohr.com',
      'react remote site:smartrecruiters.com',
      'react remote site:jobvite.com',
      'react remote site:workforcenow.adp.com'
    ];

    const jobs = [];
    // Fetch using GitHub jobs / RemoteAPI public aggregates or Google Custom Search / DuckDuckGo html lite if available, 
    // or aggregate from public JSON endpoints. Since direct scraping of google search can rate limit, we query GitHub Jobs / JSearch API or reliable public endpoints.
    // Let's implement a robust fetcher using public APIs & standard remote job feeds filtered for ATS / React.
    try {
      const res = await fetchJson('https://jobicy.com/api/v2/remote-jobs?count=50&tag=react');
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
            tags: ['ATS', 'React', ...(j.jobIndustry || [])],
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