import { resolvedLlm } from './settings.js';
import { fetchWithTimeout } from './util.js';

async function post(url, headers, body) {
  const res = await fetchWithTimeout(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }, 90000);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const msg = data?.error?.message || data?.error || data?.message || text.slice(0, 300);
    throw new Error(`LLM ${res.status}: ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
  }
  return data;
}

/**
 * Provider-agnostic chat call. Works with OpenAI, Anthropic, Gemini and any
 * OpenAI-compatible API (Groq, OpenRouter, DeepSeek, Mistral, Together, Ollama, LM Studio…).
 */
export async function chat({ system, user, json = false, maxTokens = 1200 }) {
  const { provider, apiKey, model, baseUrl } = resolvedLlm();
  if (!apiKey && provider !== 'ollama') throw new Error('No LLM API key set — add one in Settings → AI model.');
  if (!model) throw new Error('No LLM model set — add one in Settings → AI model.');

  if (provider === 'anthropic') {
    const data = await post(
      `${baseUrl}/messages`,
      { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
      { model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }
    );
    return (data.content || []).map((c) => c.text || '').join('');
  }

  if (provider === 'gemini') {
    const data = await post(
      `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
      { 'x-goog-api-key': apiKey },
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { maxOutputTokens: maxTokens * 2, ...(json ? { responseMimeType: 'application/json' } : {}) },
      }
    );
    return (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
  }

  // OpenAI and OpenAI-compatible
  const body = {
    model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  };
  if (provider === 'openai') {
    body.max_completion_tokens = maxTokens * 3; // reasoning models spend tokens before answering
    if (json) body.response_format = { type: 'json_object' };
  } else {
    body.max_tokens = maxTokens;
  }
  const headers = apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
  if (provider === 'openrouter') Object.assign(headers, { 'HTTP-Referer': 'http://localhost', 'X-Title': 'Remote Job Hunter' });
  const data = await post(`${baseUrl}/chat/completions`, headers, body);
  return data.choices?.[0]?.message?.content || '';
}

export function parseJsonLoose(text) {
  const cleaned = String(text).replace(/```(?:json)?/gi, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start > -1 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new Error('The AI reply was not valid JSON');
  }
}

export async function chatJson(opts) {
  const text = await chat({ ...opts, json: true });
  return parseJsonLoose(text);
}
