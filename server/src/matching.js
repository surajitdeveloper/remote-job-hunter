import { splitList, regionMatches } from './util.js';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function hit(text, kw) {
  // word-ish boundary match, tolerant of symbols like "node.js", "c#", ".net"
  return new RegExp(`(^|[^a-z0-9])${escapeRe(kw.toLowerCase())}($|[^a-z0-9])`, 'i').test(text);
}

/** Cheap, free relevance score (0–100) used to filter before spending LLM tokens. */
export function keywordScore(job, profile) {
  const keywords = splitList(profile.keywords);
  const excludes = splitList(profile.excludeKeywords);
  const title = (job.title || '').toLowerCase();
  const tags = (job.tags || []).join(' ').toLowerCase();
  const body = `${title}\n${tags}\n${job.description || ''}\n${job.location || ''}`.toLowerCase();

  const excludedBy = excludes.find((x) => hit(body, x));
  if (excludedBy) return { score: 0, matched: [], excludedBy };
  if (!keywords.length) return { score: 50, matched: [], excludedBy: null };

  let score = 0;
  const matched = [];
  for (const kw of keywords) {
    if (hit(title, kw)) score += 30;
    else if (hit(tags, kw)) score += 18;
    else if (hit(body, kw)) score += 8;
    else continue;
    matched.push(kw);
  }
  return { score: Math.min(100, score), matched, excludedBy: null };
}

export function annotate(job, profile) {
  const ks = keywordScore(job, profile);
  return {
    ...job,
    keywordScore: ks.score,
    matchedKeywords: ks.matched,
    excludedBy: ks.excludedBy,
    regionOk: regionMatches(job.location, profile.regions),
  };
}
