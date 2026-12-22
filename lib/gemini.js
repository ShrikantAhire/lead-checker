import { checkAnswer } from './check.js';
import { schema, system, wrap } from './schema.js';

const ADDRESS = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function callOnce(enquiry, fetcher) {
  const res = await fetcher(ADDRESS, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Api-Revision': '2026-05-20' },
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
      store: false,
      system_instruction: system,
      input: wrap(enquiry),
      generation_config: { thinking_level: 'low' },
      response_format: { type: 'text', mime_type: 'application/json', schema },
    }),
  });
  if (!res.ok) {
    // Google answers 400, not 401, when the key is wrong.
    const badKey = res.status === 400 && /api.?key/i.test(await res.text());
    throw Object.assign(new Error('Gemini refused the request'), { status: badKey ? 401 : res.status });
  }
  const data = await res.json();
  if (data.status !== 'completed') throw new Error(`Gemini stopped early: ${data.status}`);
  const answer = data.steps.filter((s) => s.type === 'model_output').flatMap((s) => s.content)
    .filter((c) => c.type === 'text').map((c) => c.text).join('');
  return checkAnswer(JSON.parse(answer), enquiry);
}

// The free plan is often busy, so wait and try again. A wrong key or a bad request will not fix itself.
export async function askGemini(enquiry, { fetcher = fetch, waits = [1500, 4000] } = {}) {
  for (let i = 0; ; i++) {
    try { return await callOnce(enquiry, fetcher); } catch (error) {
      const final = error.status >= 400 && error.status < 500 && error.status !== 429;
      if (final || i >= waits.length) throw error;
      await sleep(waits[i]);
    }
  }
}
