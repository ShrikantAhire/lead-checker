import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { activeAi } from './lib/ai.js';
import { checkAnswer } from './lib/check.js';
import { SAMPLES } from './lib/samples.js';
import { notionReady, saveLead } from './lib/notion.js';

const MAX_CHARS = 4000;
const PER_MINUTE = 6;
const SAVES_PER_DAY = 50;
const FILES = { '/': ['index.html', 'text/html'], '/style.css': ['style.css', 'text/css'], '/app.js': ['app.js', 'text/javascript'] };

const send = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
};
async function readBody(req) {
  let size = 0;
  const parts = [];
  for await (const part of req) {
    size += part.length;
    if (size <= 40_000) parts.push(part);
  }
  if (size > 40_000) throw new Error('too big');
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

// A simple limit: so many per visitor per minute, and so many in total per day. Counted in memory.
function makeLimiter(perDay, words) {
  let day = '', usedToday = 0, minute = 0, visitors = new Map();
  return (req) => {
    const now = new Date();
    if (now.toISOString().slice(0, 10) !== day) { day = now.toISOString().slice(0, 10); usedToday = 0; }
    if (Math.floor(now / 60_000) !== minute) { minute = Math.floor(now / 60_000); visitors = new Map(); }
    const who = String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim();
    const count = (visitors.get(who) || 0) + 1;
    visitors.set(who, count);
    if (count > PER_MINUTE) return `Too many ${words} in one minute. Please wait a minute and try again.`;
    if (usedToday >= perDay) return `Today’s limit for ${words} is used up. Please come back tomorrow.`;
    usedToday += 1;
    return '';
  };
}

export function createApp({ getAi = activeAi, dailyLimit = Number(process.env.DAILY_LIMIT) || 100, notion = { ready: notionReady, save: saveLead } } = {}) {
  const limitMessage = makeLimiter(dailyLimit, 'checks');
  const saveLimit = makeLimiter(SAVES_PER_DAY, 'saves');

  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'");
    const path = req.url.split('?')[0];
    try {
      if (req.method === 'GET' && FILES[path]) {
        const [file, type] = FILES[path];
        const body = await readFile(new URL(`./public/${file}`, import.meta.url));
        res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` });
        return res.end(body);
      }
      if (req.method === 'GET' && path === '/api/status') {
        return send(res, 200, { ai: getAi()?.name ?? '', notion: notion.ready(), maxChars: MAX_CHARS, samples: SAMPLES.map(({ id, label, enquiry }) => ({ id, label, enquiry })) });
      }
      if (req.method === 'POST' && path === '/api/check') {
        let body;
        try { body = await readBody(req); } catch { return send(res, 400, { error: 'That enquiry could not be read. Please paste it again.' }); }
        const enquiry = String(body?.enquiry ?? '').trim();
        if (!enquiry) return send(res, 400, { error: 'Paste an enquiry first.' });
        if (enquiry.length > MAX_CHARS) return send(res, 400, { error: `That is too long. Please keep it under ${MAX_CHARS} characters.` });
        const ai = getAi();
        if (!ai) {
          const sample = SAMPLES.find((s) => s.enquiry === enquiry);
          if (sample) return send(res, 200, { ...checkAnswer(sample.answer, enquiry), mode: 'sample' });
          return send(res, 503, { error: 'No AI is connected yet, so only the three samples work for now.' });
        }
        const limited = limitMessage(req);
        if (limited) return send(res, 429, { error: limited });
        return send(res, 200, { ...(await ai.ask(enquiry)), mode: 'live', ai: ai.name });
      }
      if (req.method === 'POST' && path === '/api/save') {
        if (!notion.ready()) return send(res, 503, { error: 'Saving to Notion is not set up on this site.' });
        let body;
        try { body = await readBody(req); } catch { return send(res, 400, { error: 'That lead could not be read. Please check it again.' }); }
        const enquiry = String(body?.enquiry ?? '').trim();
        if (!enquiry || enquiry.length > MAX_CHARS) return send(res, 400, { error: 'Check the enquiry again before you save it.' });
        let answer;
        // Check the answer again here, so a changed page cannot save made-up proof.
        try { answer = checkAnswer(body?.answer, enquiry); } catch { return send(res, 400, { error: 'Check the enquiry again before you save it.' }); }
        const sample = body?.mode === 'sample' && SAMPLES.some((s) => s.enquiry === enquiry);
        const limited = saveLimit(req);
        if (limited) return send(res, 429, { error: limited });
        const source = sample ? 'Lead Checker (sample)' : `Lead Checker (${getAi()?.name ?? 'AI'})`;
        try {
          const { url } = await notion.save({ enquiry, answer, source });
          return send(res, 200, { saved: true, url });
        } catch (error) {
          console.error('Notion save failed:', error.name, error.status ?? '');
          return send(res, 502, { error: 'Notion did not save this lead. Please try again in a minute.' });
        }
      }
      send(res, 404, { error: 'Page not found.' });
    } catch (error) {
      console.error('Request failed:', error.name, error.status ?? '');
      const keyProblem = error.status === 401 || error.status === 403;
      if (!res.headersSent) send(res, 502, { error: keyProblem ? 'The AI key was not accepted. The site owner needs to check it.' : 'The AI is busy or could not check this enquiry. Please try again in a minute.' });
      else res.end();
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try { process.loadEnvFile(); } catch { /* no .env file, for example on Render */ }
  const port = Number(process.env.PORT) || 3000;
  createApp().listen(port, '0.0.0.0', () => console.log(`Lead Checker is running on port ${port}. AI: ${activeAi()?.name ?? 'none, sample mode'}`));
}
