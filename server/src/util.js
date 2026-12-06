const UA = 'Mozilla/5.0 (compatible; RemoteJobHunter/1.0; personal job search)';

export async function fetchWithTimeout(url, options = {}, timeoutMs = 25000) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      headers: { 'User-Agent': UA, Accept: 'application/json, text/xml, */*', ...(options.headers || {}) },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(t);
  }
}

export async function fetchJson(url, options) {
  const res = await fetchWithTimeout(url, options);
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res.json();
}

export async function fetchText(url, options) {
  const res = await fetchWithTimeout(url, options);
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res.text();
}

export function decodeEntities(s = '') {
  return String(s)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&ndash;|&mdash;/g, '-')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');
}

export function stripHtml(html = '') {
  const decoded = decodeEntities(html);
  return decodeEntities(
    decoded
      .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<li[^>]*>/gi, '\n• ')
      .replace(/<\/(p|div|li|h[1-6]|ul|ol|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BAD_EMAIL = /(error-lite|duckduckgo|noreply|no-reply|donotreply|example\.|sentry|wixpress|\.png|\.jpg|\.gif|privacy@|legal@|abuse@|support@remoteok|@remotive|@weworkremotely|@himalayas|@jobicy|@arbeitnow)/i;

/** Use Google / LLM AI to find official company careers / hiring contact email if missing. */
export async function findRecruiterEmail(company, title, description = '') {
  const direct = extractApplyEmail(description);
  if (direct && !BAD_EMAIL.test(direct)) return direct;

  // Try Google search via DuckDuckGo HTML snippet extraction
  try {
    const query = encodeURIComponent(`${company} careers contact email apply hiring`);
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${query}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    });
    if (res.ok) {
      const html = await res.text();
      const found = [...new Set((html.match(EMAIL_RE) || []).map((e) => e.toLowerCase()))].filter((e) => !BAD_EMAIL.test(e));
      if (found.length > 0) return found[0];
    }
  } catch (e) {
    // ignore
  }

  // Fallback: Ask configured LLM AI for the company's official recruitment email domain format or contact address
  try {
    const { chatJson } = await import('./ai.js');
    const aiRes = await chatJson({
      maxTokens: 150,
      system: 'Provide the official HR, careers, or recruitment contact email address for the given company if publicly known, or domain email format like careers@company.com. Reply JSON only: {"email": string or null}',
      user: `Company: ${company}\nJob Title: ${title}`,
    });
    if (aiRes?.email && !BAD_EMAIL.test(aiRes.email)) {
      return String(aiRes.email).toLowerCase().trim();
    }
  } catch (e) {
    // ignore
  }

  return null;
}

export function extractApplyEmail(...texts) {
  const joined = texts.filter(Boolean).join('\n');
  const mailto = joined.match(/mailto:([^"'?\s>]+)/i);
  if (mailto && !BAD_EMAIL.test(mailto[1])) return mailto[1].toLowerCase();
  const plain = stripHtml(joined);
  const found = [...new Set((plain.match(EMAIL_RE) || []).map((e) => e.toLowerCase()))].filter((e) => !BAD_EMAIL.test(e));
  if (!found.length) return null;
  // Prefer an email that appears near apply/CV/resume wording
  const near = found.find((e) => {
    const i = plain.toLowerCase().indexOf(e);
    return /(apply|send|cv|resume|résumé|application|careers|jobs|hiring|recruiter|talent)/i.test(plain.slice(Math.max(0, i - 160), i + 40));
  });
  return near || (found.length === 1 ? found[0] : null);
}

export function dedupeKey(title = '', company = '') {
  const norm = (s) => String(s).toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  return `${norm(title)}|${norm(company)}`;
}

export function splitList(s) {
  if (Array.isArray(s)) return s.map((x) => String(x).trim()).filter(Boolean);
  return String(s || '')
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

const WORLDWIDE_RE = /(worldwide|anywhere|global|international|\bremote\b\s*$|^\s*remote\s*$|all countries|any location|no restrictions?)/i;

export function isWorldwide(location) {
  if (!location || !String(location).trim()) return true;
  return WORLDWIDE_RE.test(String(location));
}

/** true if the job's location restrictions include the user's regions or are worldwide. */
export function regionMatches(location, regions) {
  if (isWorldwide(location)) return true;
  const loc = String(location).toLowerCase();
  return splitList(regions).some((r) => r && loc.includes(r.toLowerCase()));
}

export function toIso(value) {
  if (value === undefined || value === null || value === '') return null;
  let d;
  if (typeof value === 'number') d = new Date(value < 1e12 ? value * 1000 : value);
  else if (/^\d+$/.test(String(value))) {
    const n = Number(value);
    d = new Date(n < 1e12 ? n * 1000 : n);
  } else d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function formatSalary(min, max, currency = 'USD') {
  const f = (n) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));
  const lo = Number(min) || 0;
  const hi = Number(max) || 0;
  if (!lo && !hi) return '';
  const cur = currency || 'USD';
  if (lo && hi && lo !== hi) return `${cur} ${f(lo)}–${f(hi)}`;
  return `${cur} ${f(lo || hi)}`;
}

export function truncate(s = '', n = 8000) {
  s = String(s);
  return s.length > n ? `${s.slice(0, n)}…` : s;
}
