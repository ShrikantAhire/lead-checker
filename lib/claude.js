import Anthropic from '@anthropic-ai/sdk';
import { checkAnswer } from './check.js';
import { schema, system, wrap } from './schema.js';

let client;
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
    messages: [{ role: 'user', content: wrap(enquiry) }],
  });
  if (response.stop_reason !== 'end_turn') throw new Error(`Claude stopped early: ${response.stop_reason}`);
  const answer = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return checkAnswer(JSON.parse(answer), enquiry);
}
