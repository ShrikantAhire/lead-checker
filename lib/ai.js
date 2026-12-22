import { askClaude } from './claude.js';
import { askGemini } from './gemini.js';

// Claude is used when its key is set. Otherwise Gemini. With no key, the app stays in sample mode.
export function activeAi(env = process.env) {
  if (env.ANTHROPIC_API_KEY) return { name: 'Claude', ask: askClaude };
  if (env.GEMINI_API_KEY) return { name: 'Gemini', ask: askGemini };
  return null;
}
