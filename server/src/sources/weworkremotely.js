import { fetchText, stripHtml, decodeEntities, extractApplyEmail, toIso, truncate } from '../util.js';

// Public RSS feed: https://weworkremotely.com/remote-jobs.rss
function tag(xml, name) {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decodeEntities(m[1]).trim() : '';
}

export function parseWwrRss(xml) {
  const items = xml.split(/<item>/i).slice(1).map((chunk) => chunk.split(/<\/item>/i)[0]);
  return items.map((item) => {
    const rawTitle = tag(item, 'title');
    const idx = rawTitle.indexOf(':');
    const company = idx > -1 ? rawTitle.slice(0, idx).trim() : '';
    const title = idx > -1 ? rawTitle.slice(idx + 1).trim() : rawTitle;
    const descHtml = tag(item, 'description');
    const link = tag(item, 'link') || tag(item, 'guid');
    return {
      source: 'weworkremotely',
      sourceId: tag(item, 'guid') || link,
      title,
      company,
      logo: (item.match(/<media:content[^>]*url="([^"]+)"/i) || [])[1] || '',
      url: link,
      applyEmail: extractApplyEmail(descHtml),
      location: tag(item, 'region') || 'Anywhere in the World',
      tags: [tag(item, 'category'), tag(item, 'skills')].filter(Boolean),
      jobType: tag(item, 'type'),
      salary: '',
      description: truncate(stripHtml(descHtml)),
      postedAt: toIso(tag(item, 'pubDate')),
    };
  });
}

export default {
  name: 'weworkremotely',
  label: 'We Work Remotely',
  site: 'https://weworkremotely.com',
  async fetch() {
    const xml = await fetchText('https://weworkremotely.com/remote-jobs.rss');
    return parseWwrRss(xml).filter((j) => j.title && j.url);
  },
};
