import { readFileSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { FACTS, checkAnswer } from './check.js';

const system = readFileSync(new URL('../prompts/system-prompt.md', import.meta.url), 'utf8');
const text = { type: 'string' };
const object = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const schema = object({
  decision: { type: 'string', enum: ['qualified', 'nurture', 'human'] },
  reason: text,
  proof: object(Object.fromEntries(FACTS.map((f) => [f, text]))),
  missing: { type: 'array', items: text },
  reply: text,
});

let client;
export const isConnected = () => Boolean(process.env.ANTHROPIC_API_KEY);

export async function askClaude(enquiry) {
  client ??= new Anthropic({ timeout: 60_000, maxRetries: 2 });
  const response = await client.beta.messages.create({
    model: process.env.CLAUDE_MODEL || 'claude-opus-5-5',
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    thinking: { type: 'adaptive' },
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
    system,
    // "<" is escaped so an enquiry cannot close the tag early.
    messages: [{ role: 'user', content: `<enquiry>\n${enquiry.replaceAll('<', '&lt;')}\n</enquiry>` }],
  });
  if (response.stop_reason !== 'end_turn') throw new Error(`Claude stopped early: ${response.stop_reason}`);
  const answer = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return checkAnswer(JSON.parse(answer), enquiry);
}
