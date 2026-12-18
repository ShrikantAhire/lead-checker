# Lead Checker

Paste a sales enquiry. Claude says if it is a good lead, shows the exact words that prove it, and drafts a reply.

## Run it
1. Install Node.js 20 or newer.
2. Run `npm install`, then `npm start`.
3. Open http://localhost:3000.

Without an API key the app runs in sample mode. Three made-up enquiries show how it works, and each answer is labelled as a sample.

## Connect Claude
Add an environment variable named `ANTHROPIC_API_KEY`, then restart. `CLAUDE_MODEL` and `DAILY_LIMIT` are optional. The limit counter lives in memory and resets whenever the app restarts or sleeps, so also set a spending limit in the Claude Console.

## Put it on Render
1. Put these files in a GitHub repository. Leave out `node_modules` and `.env`.
2. In Render, choose **New**, then **Web Service**, and pick the repository.
3. Use build command `npm ci`, start command `npm start` and the **Free** plan.

A free Render app sleeps after 15 minutes without visitors. The next visit takes about a minute, so open the page before a demo.

## Test
Run `npm test`.
