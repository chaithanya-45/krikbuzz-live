import './env.js';

export function activeProvider() {
  if (process.env.LLM_DISABLED === '1') return null;
  const has = {
    groq: Boolean(process.env.GROQ_API_KEY),
    gemini: Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY),
    openrouter: Boolean(process.env.OPENROUTER_API_KEY),
  };
  const forced = (process.env.LLM_PROVIDER || '').toLowerCase();
  if (forced && has[forced]) return forced;
  if (has.groq) return 'groq';
  if (has.gemini) return 'gemini';
  if (has.openrouter) return 'openrouter';
  return null;
}

async function postJson(url, { headers, body, timeout = 4000 }) {
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw new Error(`LLM ${res.status}`);
  return res.json();
}

export async function complete(prompt, { timeout = 4000, maxTokens = 160 } = {}) {
  const provider = activeProvider();
  if (!provider) return null;
  try {
    if (provider === 'groq') {
      const data = await postJson('https://api.groq.com/openai/v1/chat/completions', {
        timeout,
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: {
          model: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
          temperature: 0.3,
          max_tokens: maxTokens,
          messages: [{ role: 'user', content: prompt }],
        },
      });
      return data.choices?.[0]?.message?.content?.trim() || null;
    }
    if (provider === 'gemini') {
      const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
      const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
      const data = await postJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
        {
          timeout,
          headers: { 'Content-Type': 'application/json' },
          body: {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.3, maxOutputTokens: maxTokens },
          },
        },
      );
      const parts = data.candidates?.[0]?.content?.parts || [];
      return parts.map((p) => p.text || '').join('').trim() || null;
    }
    const data = await postJson('https://openrouter.ai/api/v1/chat/completions', {
      timeout,
      headers: {
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: {
        model: process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
        temperature: 0.3,
        max_tokens: maxTokens,
        messages: [{ role: 'user', content: prompt }],
      },
    });
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch (err) {
    console.error(`llm (${provider})`, err.message);
    return null;
  }
}
