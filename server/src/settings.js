import { readJson, writeJson } from './store.js';

export const LLM_PRESETS = {
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  anthropic: { baseUrl: 'https://api.anthropic.com/v1', model: 'claude-haiku-5-5' },
  gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.5-flash' },
  groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
  openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
  deepseek: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  mistral: { baseUrl: 'https://api.mistral.ai/v1', model: 'mistral-small-latest' },
  together: { baseUrl: 'https://api.together.xyz/v1', model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo' },
  ollama: { baseUrl: 'http://localhost:11434/v1', model: 'llama3.1' },
  custom: { baseUrl: '', model: '' },
};

export const DEFAULT_SETTINGS = {
  profile: {
    name: '',
    email: '',
    phone: '',
    linkedin: '',
    portfolio: '',
    // Jobs restricted to other regions are hidden/skipped unless they mention one of these
    regions: 'worldwide, anywhere, global, india, asia, apac, emea, ist',
    keywords: 'react, node, javascript, typescript, full stack, php, laravel',
    excludeKeywords: 'us citizens only, security clearance, us only, must be located in the us',
  },
  sources: {
    remotive: true,
    remoteok: true,
    arbeitnow: true,
    jobicy: true,
    himalayas: true,
    weworkremotely: true,
    ats: true,
    wfh: true,
    remotejobs: true,
    ats: true,
  },
  llm: { provider: '', apiKey: '', model: '', baseUrl: '' },
  outlook: { method: '', clientId: '', tenant: '', smtpUser: '', smtpPass: '', gmailUser: '', gmailPass: '' },
  automation: {
    fetchSchedule: '0 */6 * * *', // every 6 hours (Remotive asks for max ~4 calls/day)
    autoProcess: false, // score + draft new matching jobs after each fetch
    autoSend: false, // actually email applications (only for jobs that list an apply email)
    minKeywordScore: 30,
    minMatchScore: 70,
    maxLlmPerRun: 15,
    dailySendLimit: 10,
    onlyRegionMatch: true,
    maxJobAgeDays: 14,
    keepDays: 45,
  },
};

const SECRETS = [
  ['llm', 'apiKey'],
  ['outlook', 'smtpPass'],
  ['outlook', 'gmailPass'],
];
const MASK = '••••••••';

function merge(base, over) {
  const out = { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(base[k] || {}, v) : v;
  }
  return out;
}

/** Full settings with secrets (server-side use only). Env vars fill empty fields. */
export function getSettings() {
  const s = merge(DEFAULT_SETTINGS, readJson('settings.json', {}));
  const env = process.env;
  s.llm.provider ||= env.LLM_PROVIDER || 'openai';
  s.llm.apiKey ||= env.LLM_API_KEY || '';
  s.llm.model ||= env.LLM_MODEL || '';
  s.llm.baseUrl ||= env.LLM_BASE_URL || '';
  s.outlook.method ||= env.OUTLOOK_METHOD || 'graph';
  s.outlook.clientId ||= env.OUTLOOK_CLIENT_ID || '';
  s.outlook.tenant ||= env.OUTLOOK_TENANT || 'common';
  s.outlook.smtpUser ||= env.SMTP_USER || '';
  s.outlook.smtpPass ||= env.SMTP_PASS || '';
  s.outlook.gmailUser ||= env.GMAIL_USER || '';
  s.outlook.gmailPass ||= env.GMAIL_PASS || '';
  return s;
}

export function resolvedLlm() {
  const { llm } = getSettings();
  const preset = LLM_PRESETS[llm.provider] || LLM_PRESETS.custom;
  return {
    provider: llm.provider,
    apiKey: llm.apiKey,
    model: llm.model || preset.model,
    baseUrl: (llm.baseUrl || preset.baseUrl || '').replace(/\/+$/, ''),
  };
}

/** Settings safe to send to the browser. */
export function getPublicSettings() {
  const s = structuredClone(getSettings());
  for (const [section, key] of SECRETS) {
    const v = s[section][key];
    s[section][`${key}Set`] = Boolean(v);
    s[section][key] = v ? `${MASK}${String(v).slice(-4)}` : '';
  }
  s.llmPresets = LLM_PRESETS;
  return s;
}

export function updateSettings(incoming) {
  const current = readJson('settings.json', {});
  const next = merge(current, incoming || {});
  delete next.llmPresets;
  for (const [section, key] of SECRETS) {
    delete next[section]?.[`${key}Set`];
    const v = next[section]?.[key];
    if (typeof v === 'string' && v.startsWith(MASK)) next[section][key] = current?.[section]?.[key] || '';
  }
  writeJson('settings.json', next);
  return getPublicSettings();
}
