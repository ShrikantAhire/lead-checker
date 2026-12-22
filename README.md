# Lead Checker

Paste a sales enquiry. The AI says if it is a good lead, shows the exact words that prove it, and drafts a reply.

## Capstone write-up
Lead Checker is my capstone for the Menler AI Generalist fellowship. A salesperson pastes one enquiry and gets a decision, the exact words that prove it, the questions to ask next and a reply to send. One click saves the lead to Notion through Notion's MCP server, and a Claude Routine sums up the week's leads in Slack every Friday. Live answers come from Gemini's free plan for now. The Claude API code is written and tested, and takes over when a Claude key is set.

Results: 12 of 12 made-up test enquiries got the expected decision, with no reply promising a result. Checks take about 6 seconds. 20 automated tests pass without a key.

What I learned: a rule in the prompt is a request, not a guarantee. Gemini kept promising dates until I added a bad and a good example, so the code now checks every quote and warns about promises before anyone sees them. Testing CLAUDE.md with a fresh Claude session found a gap I would have missed. Keeping to one flow let me finish the product end to end.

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

## Save leads to Notion (optional)
The Save button sends a checked lead to a Notion database through Notion's official MCP server, which the app starts by itself.
1. In Notion, open Settings, then Connections, then Develop or manage integrations. Create an internal integration and copy its secret.
2. Open your lead database, click the three dots, then Connections, and add the integration.
3. Set `NOTION_TOKEN` to the secret and `NOTION_DATABASE_ID` to the database ID (the 32 characters in its link).

The app writes only the fields your database has, out of: a title, Decision, Source, Message, Reason, Next step, Need, Budget, Authority, Timeline and Received. Without the two settings the Save button is hidden.

## Put it on Render
1. Put these files in a GitHub repository. Leave out `node_modules` and `.env`.
2. In Render, choose **New**, then **Web Service**, and pick the repository.
3. Use build command `npm ci`, start command `npm start` and the **Free** plan.

A free Render app sleeps after 15 minutes without visitors. The next visit takes about a minute, so open the page before a demo.

## Test
Run `npm test`. It needs no key.

Run `npm run try-leads` to send 12 made-up enquiries to the connected AI and see how many it gets right.
