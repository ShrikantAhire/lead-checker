# Lead Checker

Paste a sales enquiry. The AI says if it is a good lead, shows the exact words that prove it, and drafts a reply.

## Run it
1. Install Node.js 20.12 or newer.
2. Run `npm install`, then `npm start`.
3. Open http://localhost:3000.

Without an API key the app runs in sample mode. Three made-up enquiries show how it works, and each answer is labelled as a sample.

## Connect an AI
Add one key, then restart. On your computer, put it in a file named `.env` (see `.env.example`). On Render, add it under **Environment**.

| Key | AI used |
|---|---|
| `ANTHROPIC_API_KEY` | Claude. Used first if both keys are set. Needs paid credit. |
| `GEMINI_API_KEY` | Gemini. Has a free plan, which can be busy at times. |

On Gemini's free plan, Google may use the text to improve its products, so paste made-up enquiries only.

`CLAUDE_MODEL`, `GEMINI_MODEL` and `DAILY_LIMIT` are optional. The limit counter lives in memory and resets whenever the app restarts or sleeps, so if you use Claude, also set a spending limit in the Claude Console.

## Put it on Render
1. Put these files in a GitHub repository. Leave out `node_modules` and `.env`.
2. In Render, choose **New**, then **Web Service**, and pick the repository.
3. Use build command `npm ci`, start command `npm start` and the **Free** plan.

A free Render app sleeps after 15 minutes without visitors. The next visit takes about a minute, so open the page before a demo.

## Test
Run `npm test`. It needs no key.

Run `npm run try-leads` to send 12 made-up enquiries to the connected AI and see how many it gets right.
