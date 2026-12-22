import { readFileSync } from 'node:fs';
import { FACTS } from './check.js';

// The instructions and the answer format are the same for every AI.
export const system = readFileSync(new URL('../prompts/system-prompt.md', import.meta.url), 'utf8');
const text = { type: 'string' };
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
export const schema = object({
  decision: { type: 'string', enum: ['qualified', 'nurture', 'human'] },
  reason: text,
  proof: object(Object.fromEntries(FACTS.map((f) => [f, text]))),
  missing: { type: 'array', items: text },
  reply: text,
});
// "<" is escaped so an enquiry cannot close the tag early.
export const wrap = (enquiry) => `<enquiry>\n${enquiry.replaceAll('<', '&lt;')}\n</enquiry>`;
