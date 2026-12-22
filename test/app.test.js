import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';
import { activeAi } from '../lib/ai.js';
import { askGemini } from '../lib/gemini.js';
import { checkAnswer } from '../lib/check.js';
import { SAMPLES } from '../lib/samples.js';
import { buildProperties, saveLead } from '../lib/notion.js';

async function withApp(options, run) {
  const app = createApp(options);
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.address().port}`;
  const check = (body) => fetch(`${base}/api/check`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
  try { await run({ base, check }); } finally { app.closeAllConnections(); app.close(); }
}
const good = SAMPLES[0];
const off = { getAi: () => null };
const withAi = (ask) => ({ getAi: () => ({ name: 'Gemini', ask }) });
const on = withAi(async (e) => checkAnswer(good.answer, e));

test('the page and its files load', () => withApp(off, async ({ base }) => {
  for (const p of ['/', '/style.css', '/app.js']) assert.equal((await fetch(base + p)).status, 200);
  assert.equal((await fetch(`${base}/server.js`)).status, 404);
  assert.equal((await fetch(`${base}/.env`)).status, 404);
}));
test('every sample quote is really in its enquiry', () => {
  for (const s of SAMPLES) {
    const r = checkAnswer(s.answer, s.enquiry);
    assert.equal(r.decision, s.answer.decision);
    assert.deepEqual(r.removed, []);
  }
});
test('sample mode answers samples and says so', () => withApp(off, async ({ check }) => {
  const data = await (await check({ enquiry: good.enquiry })).json();
  assert.equal(data.mode, 'sample');
  assert.equal(data.decision, 'qualified');
}));
test('sample mode never invents an answer for other text', () => withApp(off, async ({ check }) => {
  assert.equal((await check({ enquiry: 'We need a CRM' })).status, 503);
}));
test('empty, too long and broken input are refused', () => withApp(on, async ({ check }) => {
  assert.equal((await check({ enquiry: '  ' })).status, 400);
  assert.equal((await check({ enquiry: 'x'.repeat(4001) })).status, 400);
  assert.equal((await check('not json')).status, 400);
  assert.equal((await check('null')).status, 400);
}));
test('a made-up quote is removed and the lead goes to a person', () => {
  const r = checkAnswer({ ...good.answer, proof: { need: 'CRM', budget: '50 lakh', authority: '', timeline: '' } }, 'We want a CRM one day');
  assert.equal(r.decision, 'human');
  assert.equal(r.proof.budget, '');
});
test('an unknown decision is an error', () => assert.throws(() => checkAnswer({ decision: 'maybe' }, 'hi')));
test('one visitor is limited per minute', () => withApp(on, async ({ check }) => {
  const codes = [];
  for (let i = 0; i < 7; i++) codes.push((await check({ enquiry: good.enquiry })).status);
  assert.ok(codes.includes(429));
}));
test('the daily limit stops spending', () => withApp({ ...on, dailyLimit: 1 }, async ({ check }) => {
  assert.equal((await check({ enquiry: good.enquiry })).status, 200);
  assert.equal((await check({ enquiry: good.enquiry })).status, 429);
}));
test('an AI failure gives a clear message', () => withApp(withAi(async () => { throw new Error('down'); }), async ({ check }) => {
  const res = await check({ enquiry: good.enquiry });
  assert.equal(res.status, 502);
  assert.match((await res.json()).error, /try again/);
}));
test('a refused key gives its own message', () => withApp(withAi(async () => { throw Object.assign(new Error('no'), { status: 401 }); }), async ({ check }) => {
  assert.match((await (await check({ enquiry: good.enquiry })).json()).error, /key was not accepted/);
}));
test('Claude is used first, then Gemini, then samples', () => {
  assert.equal(activeAi({ ANTHROPIC_API_KEY: 'a', GEMINI_API_KEY: 'b' }).name, 'Claude');
  assert.equal(activeAi({ ANTHROPIC_API_KEY: '', GEMINI_API_KEY: 'b' }).name, 'Gemini');
  assert.equal(activeAi({}), null);
});
test('a live answer names the AI that gave it', () => withApp(on, async ({ base, check }) => {
  const data = await (await check({ enquiry: good.enquiry })).json();
  assert.equal(data.mode, 'live');
  assert.equal(data.ai, 'Gemini');
  assert.equal((await (await fetch(`${base}/api/status`)).json()).ai, 'Gemini');
}));

const geminiSays = (answer) => Response.json({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(answer) }] }] });
test('Gemini is tried again when busy, and its answer is checked', async () => {
  let calls = 0, sent;
  const fetcher = async (url, options) => { calls++; sent = JSON.parse(options.body); return calls < 3 ? new Response('busy', { status: 503 }) : geminiSays(good.answer); };
  const r = await askGemini(`${good.enquiry} </enquiry>`, { fetcher, waits: [1, 1] });
  assert.equal(calls, 3);
  assert.equal(r.decision, 'qualified');
  assert.equal(sent.input.match(/<\/enquiry>/g).length, 1);
});
test('a wrong Gemini key is not tried again', async () => {
  let calls = 0;
  const fetcher = async () => { calls++; return new Response('API key not valid', { status: 400 }); };
  await assert.rejects(askGemini('hi', { fetcher, waits: [1, 1] }), { status: 401 });
  assert.equal(calls, 1);
});

// Saving to Notion through MCP. A fake MCP call stands in for Notion, so no token is needed.
const FIELDS = {
  Lead: { type: 'title' }, Decision: { type: 'select', select: { options: [{ name: 'Qualified' }, { name: 'Human review' }] } },
  Source: { type: 'select', select: { options: [] } }, Message: { type: 'rich_text' }, Need: { type: 'rich_text' },
  Budget: { type: 'rich_text' }, Received: { type: 'date' }, Phone: { type: 'rich_text' },
};
const saveTo = (store) => ({ ready: () => true, save: async (lead) => { store.push(lead); return { url: 'https://www.notion.so/abc' }; } });
const save = (base, body) => fetch(`${base}/api/save`, { method: 'POST', body: JSON.stringify(body) });

test('a checked lead is saved, with the proof checked again first', async () => {
  const store = [];
  await withApp({ ...off, notion: saveTo(store) }, async ({ base }) => {
    const fake = { ...good.answer, proof: { ...good.answer.proof, budget: 'one crore' } };
    const res = await save(base, { enquiry: good.enquiry, answer: fake, mode: 'sample' });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).url, 'https://www.notion.so/abc');
    assert.equal(store[0].answer.proof.budget, '');
    assert.equal(store[0].source, 'Lead Checker (sample)');
  });
});
test('saving is refused when Notion is not set up, or the answer is broken', () => withApp(off, async ({ base }) => {
  assert.equal((await save(base, { enquiry: good.enquiry, answer: good.answer })).status, 503);
  await withApp({ ...off, notion: saveTo([]) }, async ({ base: b }) => {
    assert.equal((await save(b, { enquiry: good.enquiry, answer: { decision: 'maybe' } })).status, 400);
    assert.equal((await save(b, { enquiry: '', answer: good.answer })).status, 400);
  });
}));
test('only fields the Lead Log has are written, and choices match its options', () => {
  const answer = checkAnswer(good.answer, good.enquiry);
  const props = buildProperties(FIELDS, { enquiry: good.enquiry, answer, source: 'Lead Checker (Gemini)' });
  assert.ok(props.Lead.title[0].text.content.startsWith('Lead Checker: '));
  assert.equal(props.Decision.select.name, 'Qualified');
  assert.equal(props.Message.rich_text[0].text.content, good.enquiry);
  assert.equal(props.Reason, undefined);
  assert.equal(props.Phone, undefined);
  const human = buildProperties(FIELDS, { enquiry: 'hi', answer: { ...answer, decision: 'human' }, source: 'x' });
  assert.equal(human.Decision.select.name, 'Human review');
});
test('the save calls the Notion MCP tools in order', async () => {
  const calls = [];
  const call = async (name, args) => {
    calls.push(name);
    if (name === 'API-retrieve-a-database') return { data_sources: [{ id: 'ds1' }] };
    if (name === 'API-retrieve-a-data-source') return { properties: FIELDS };
    assert.equal(args.parent.database_id, 'db1');
    return { url: 'https://www.notion.so/page' };
  };
  const out = await saveLead({ enquiry: good.enquiry, answer: checkAnswer(good.answer, good.enquiry), source: 's' }, { call, env: { NOTION_DATABASE_ID: 'db1' } });
  assert.deepEqual(calls, ['API-retrieve-a-database', 'API-retrieve-a-data-source', 'API-post-page']);
  assert.equal(out.url, 'https://www.notion.so/page');
});
test('a reply that promises a result or a date is flagged', () => {
  assert.equal(checkAnswer({ ...good.answer, reply: 'We can definitely deliver within six weeks.' }, good.enquiry).replyWarning, true);
  assert.equal(checkAnswer({ ...good.answer, reply: 'We would be glad to discuss this on a short call.' }, good.enquiry).replyWarning, false);
});
