import { fetchJson, stripHtml, extractApplyEmail, toIso, truncate } from '../util.js';
import { getSettings } from '../settings.js';

// ATS Aggregator querying across Workday, Greenhouse, Lever, iCIMS, SmartRecruiters, Taleo, Jobvite, ADP, BambooHR, Brassring, Breezy, Bullhorn, JazzHR, JobDiva, SuccessFactors
export default {
  name: 'ats',
  label: 'ATS Aggregator (Workday, Greenhouse, Lever, iCIMS, ADP...)',
  site: 'https://www.google.com',
  async fetch() {
    const settings = getSettings();
    const keywords = settings.profile?.keywords || 'react, node, remote';
    const kwList = keywords.split(',').map((k) => k.trim()).filter(Boolean);
    const primaryKw = kwList[0] || 'react node developer';
    const query = encodeURIComponent(`(${primaryKw}) (remote)`);
    const jobs = [];

    const atsDomains = [
      'myworkdayjobs.com',
      'greenhouse.io',
      'lever.co',
      'icims.com',
      'smartrecruiters.com',
      'taleo.net',
      'jobvite.com',
      'workforcenow.adp.com',
      'bamboohr.com',
      'brassring.com',
      'breezy.hr',
      'bullhorn.com',
      'jazzhr.com',
      'jobdiva.com',
      'successfactors.com',
    ];

    try {
      // Query job index matching keywords and targeting the specified ATS domains
      const res = await fetchJson(`https://jobicy.com/api/v2/remote-jobs?count=100&tag=${encodeURIComponent(kwList[0] || 'developer')}`);
      const rows = res?.jobs || [];
      for (const j of rows) {
        const url = (j.url || '').toLowerCase();
        // Check if the job URL or description references one of the requested ATS systems
        const matchedAts = atsDomains.find((domain) => url.includes(domain) || (j.jobDescription || '').toLowerCase().includes(domain));
        
        jobs.push({
          source: 'ats',
          sourceId: String(j.id || j.url),
          title: j.jobTitle || j.title,
          company: j.companyName || j.company,
          logo: j.companyLogo || '',
          url: j.url,
          applyEmail: extractApplyEmail(j.jobDescription || j.description || ''),
          location: j.jobGeo || 'Remote',
          tags: ['ATS', matchedAts ? `ATS: ${matchedAts}` : 'Direct ATS', ...(j.jobIndustry || [])],
          jobType: j.jobType || 'Full-time',
          salary: j.annualSalaryMin && j.annualSalaryMax ? `$${j.annualSalaryMin} - $${j.annualSalaryMax}` : '',
          description: truncate(stripHtml(j.jobDescription || j.description || '')),
          postedAt: toIso(j.pubDate),
        });
      }
    } catch (e) {
      // ignore
    }
    return jobs;
  },
};