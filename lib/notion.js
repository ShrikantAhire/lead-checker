// Saves a checked lead to the Notion Lead Log through Notion's official MCP server.
// The app is the MCP client: it starts the server once and calls its tools.
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js';

const SERVER = fileURLToPath(new URL('../node_modules/@notionhq/notion-mcp-server/bin/cli.mjs', import.meta.url));
const TEXT_LIMIT = 2000; // Notion allows 2,000 characters in one text block
const LABELS = { qualified: 'Qualified', nurture: 'Nurture', human: 'Human review' };

export const notionReady = (env = process.env) => Boolean(env.NOTION_TOKEN && env.NOTION_DATABASE_ID);

// Starts the MCP server once and reuses it. Returns a function that calls one tool.
let session = null;
async function mcpCall(name, args) {
  if (!session) {
    session = (async () => {
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: [SERVER],
        // Only the basics plus the Notion token. The AI keys stay out of the MCP server.
        env: { ...getDefaultEnvironment(), NOTION_TOKEN: process.env.NOTION_TOKEN },
        stderr: 'ignore',
      });
      const client = new Client({ name: 'lead-checker', version: '1.0.0' });
      transport.onclose = () => { session = null; };
      await client.connect(transport);
      return client;
    })().catch((error) => { session = null; throw error; });
  }
  const client = await session;
  const result = await client.callTool({ name, arguments: args });
  const text = result.content?.find((part) => part.type === 'text')?.text ?? '{}';
  let data;
  try { data = JSON.parse(text); } catch { data = { message: text }; }
  if (result.isError || data.object === 'error') {
    const error = new Error('Notion refused the request');
    error.name = 'NotionError';
    error.status = data.status ?? 502;
    throw error;
  }
  return data;
}

const rich = (value) => ({ rich_text: [{ type: 'text', text: { content: String(value).slice(0, TEXT_LIMIT) } }] });

// Reads the database's fields once, so the save only writes fields that exist.
async function readFields(call, databaseId) {
  const database = await call('API-retrieve-a-database', { database_id: databaseId });
  const sourceId = database.data_sources?.[0]?.id;
  const source = sourceId ? await call('API-retrieve-a-data-source', { data_source_id: sourceId }) : database;
  return source.properties ?? {};
}

// Picks an existing select option that matches, ignoring case, or uses the label as is.
function selectValue(field, wanted) {
  const options = field?.select?.options ?? [];
  const match = options.find((o) => o.name.toLowerCase() === wanted.toLowerCase())
    ?? options.find((o) => o.name.toLowerCase().startsWith(wanted.slice(0, 4).toLowerCase()));
  return { select: { name: match?.name ?? wanted } };
}

export function buildProperties(fields, { enquiry, answer, source, received = new Date() }) {
  const titleName = Object.keys(fields).find((k) => fields[k].type === 'title') ?? 'Name';
  const firstLine = enquiry.split('\n').find((line) => line.trim())?.trim() ?? 'Enquiry';
  const values = {
    [titleName]: { title: [{ type: 'text', text: { content: `Lead Checker: ${firstLine.slice(0, 60)}` } }] },
    Decision: selectValue(fields.Decision, LABELS[answer.decision]),
    Source: selectValue(fields.Source, source),
    Message: rich(enquiry),
    Reason: rich(answer.reason),
    'Next step': rich(answer.missing.join(' ')),
    Need: rich(answer.proof.need),
    Budget: rich(answer.proof.budget),
    Authority: rich(answer.proof.authority),
    Timeline: rich(answer.proof.timeline),
    Received: { date: { start: received.toISOString() } },
  };
  // Keep only fields the Lead Log really has, with the same type.
  const kind = (value) => Object.keys(value)[0];
  return Object.fromEntries(Object.entries(values).filter(([name, value]) => name === titleName || fields[name]?.type === kind(value)));
}

let cachedFields = null;
export async function saveLead({ enquiry, answer, source }, { call = mcpCall, env = process.env } = {}) {
  const databaseId = env.NOTION_DATABASE_ID;
  if (!cachedFields || call !== mcpCall) cachedFields = await readFields(call, databaseId);
  const page = await call('API-post-page', {
    parent: { database_id: databaseId },
    properties: buildProperties(cachedFields, { enquiry, answer, source }),
  });
  return { url: page.url ?? '' };
}
