// Runs the 12 made-up enquiries through the connected AI and prints the score: npm run try-leads
import { activeAi } from '../lib/ai.js';
import { LEADS } from './leads.js';
import { PROMISE } from '../lib/check.js';

try { process.loadEnvFile(new URL('../.env', import.meta.url)); } catch { /* no .env file */ }
const ai = activeAi();
if (!ai) { console.error('No AI key found. Add GEMINI_API_KEY to the .env file first.'); process.exit(1); }

let right = 0, failed = 0, promises = 0;
for (const [i, lead] of LEADS.entries()) {
  if (i) await new Promise((r) => setTimeout(r, 4000)); // stay under the free plan's limit per minute
  try {
    const r = await ai.ask(lead.enquiry);
    const ok = r.decision === lead.expect;
    if (ok) right++;
    console.log(`${ok ? 'RIGHT' : 'WRONG'}  ${lead.id}: got ${r.decision}, expected ${lead.expect}${r.removed.length ? ` (quotes removed: ${r.removed.join(', ')})` : ''}`);
    if (!ok) console.log(`       reason: ${r.reason}`);
    const p = r.reply.match(PROMISE);
    if (p) { promises++; console.log(`       reply promises something: "${p[0]}"`); }
  } catch (error) {
    failed++;
    console.log(`FAILED ${lead.id}: ${error.status ?? ''} ${error.message}`);
    if (error.status === 401 || error.status === 403) { console.error('The key was not accepted, so the run stopped.'); process.exit(1); }
  }
}
console.log(`\n${ai.name}: ${right} of ${LEADS.length} right, ${failed} failed, ${promises} replies with a promise`);
