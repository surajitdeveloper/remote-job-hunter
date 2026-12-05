async function request(method, url, body) {
  const opts = { method, headers: {} };
  if (body instanceof FormData) opts.body = body;
  else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const enc = encodeURIComponent;

export const api = {
  meta: () => request('GET', '/api/meta'),
  jobs: (params) => request('GET', `/api/jobs?${new URLSearchParams(params)}`),
  job: (id) => request('GET', `/api/jobs/${enc(id)}`),
  analyze: (id) => request('POST', `/api/jobs/${enc(id)}/analyze`),
  draft: (id) => request('POST', `/api/jobs/${enc(id)}/draft`),
  refresh: (process) => request('POST', `/api/refresh${process ? '?process=1' : ''}`),
  runAutomation: () => request('POST', '/api/automation/run'),

  applications: () => request('GET', '/api/applications'),
  updateApplication: (id, patch) => request('PUT', `/api/applications/${enc(id)}`, patch),
  sendApplication: (id) => request('POST', `/api/applications/${enc(id)}/send`),
  deleteApplication: (id) => request('DELETE', `/api/applications/${enc(id)}`),

  settings: () => request('GET', '/api/settings'),
  saveSettings: (s) => request('PUT', '/api/settings', s),
  cv: () => request('GET', '/api/cv'),
  uploadCv: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return request('POST', '/api/cv', fd);
  },
  deleteCv: () => request('DELETE', '/api/cv'),
  cvKeywords: () => request('POST', '/api/cv/keywords'),
  testLlm: () => request('POST', '/api/llm/test'),

  outlookStatus: () => request('GET', '/api/outlook/status'),
  outlookLogin: () => request('POST', '/api/outlook/login'),
  outlookLogout: () => request('POST', '/api/outlook/logout'),
  outlookTest: () => request('POST', '/api/outlook/test', {}),
};

export function timeAgo(iso) {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}
