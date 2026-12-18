import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';
import { checkAnswer } from '../lib/check.js';
import { SAMPLES } from '../lib/samples.js';

async function withApp(options, run) {
  const app = createApp(options);
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.address().port}`;
  const check = (body) => fetch(`${base}/api/check`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
  try { await run({ base, check }); } finally { app.closeAllConnections(); app.close(); }
}
const good = SAMPLES[0];
const off = { connected: () => false };
const on = { connected: () => true, ask: async (e) => checkAnswer(good.answer, e) };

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
test('a Claude failure gives a clear message', () => withApp({ ...on, ask: async () => { throw new Error('down'); } }, async ({ check }) => {
  const res = await check({ enquiry: good.enquiry });
  assert.equal(res.status, 502);
  assert.match((await res.json()).error, /try again/);
}));
