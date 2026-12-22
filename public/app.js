const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
const TITLES = { qualified: 'Good lead. Call them.', nurture: 'Not ready yet. Stay in touch.', human: 'Unclear. Read it yourself.' };
const FACTS = { need: 'Need', budget: 'Budget', authority: 'Who decides', timeline: 'Timeline' };
const result = $('result'), box = $('enquiry'), go = $('go');
let maxChars = 4000, notionOn = false, lastEnquiry = '';

function saveButton(data) {
  const wrap = el('div', '', 'save');
  const button = el('button', 'Save to Notion Lead Log', 'copy');
  const note = el('p', '', 'saved');
  button.type = 'button';
  button.onclick = async () => {
    button.disabled = true; button.textContent = 'Saving to Notion';
    try {
      const res = await fetch('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enquiry: lastEnquiry, answer: data, mode: data.mode }) });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error);
      button.textContent = 'Saved';
      note.replaceChildren('Saved to your Notion Lead Log through MCP. ');
      if (/^https:\/\/((www\.)?notion\.so|app\.notion\.com|(www\.)?notion\.com)\//.test(out.url)) {
        const link = el('a', 'Open it in Notion');
        link.href = out.url; link.target = '_blank'; link.rel = 'noopener';
        note.append(link);
      }
    } catch (error) {
      button.disabled = false; button.textContent = 'Save to Notion Lead Log';
      note.textContent = error.message || 'The connection failed. Please try again.';
    }
  };
  wrap.append(button, note);
  return wrap;
}

const count = () => { $('count').textContent = box.value.length ? `${box.value.length} of ${maxChars} characters` : ''; };
const showError = (message) => result.replaceChildren(el('p', message, 'error'));

function show(data) {
  const nodes = [];
  nodes.push(el('p', data.mode === 'sample' ? 'Sample answer, written in advance. This is not live AI output.' : `Checked live by ${data.ai}. Please review before you act on it.`, 'mode'));
  nodes.push(el('h2', TITLES[data.decision], `decision ${data.decision}`), el('p', data.reason));
  nodes.push(el('h3', 'Proof from the enquiry'));
  const list = el('dl');
  for (const [key, name] of Object.entries(FACTS)) {
    const row = el('div'), value = el('dd', '', data.proof[key] ? '' : 'none');
    value.append(data.proof[key] ? el('mark', data.proof[key]) : 'Not stated');
    row.append(el('dt', name), value);
    list.append(row);
  }
  nodes.push(list);
  if (data.missing.length) {
    const ul = el('ul');
    data.missing.forEach((q) => ul.append(el('li', q)));
    nodes.push(el('h3', 'Ask next'), ul);
  }
  if (data.reply) {
    const copy = el('button', 'Copy reply', 'copy');
    copy.type = 'button';
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(data.reply); copy.textContent = 'Copied'; }
      catch { copy.textContent = 'Select the text to copy it'; }
    };
    nodes.push(el('h3', 'Reply you can send'), el('p', data.reply, 'reply'));
    if (data.replyWarning) nodes.push(el('p', 'Check this reply before you send it. It may promise a result or a date.', 'warn'));
    nodes.push(copy);
  }
  if (notionOn) nodes.push(saveButton(data));
  result.replaceChildren(...nodes);
}

async function check() {
  if (go.disabled) return;
  if (!box.value.trim()) { showError('Paste an enquiry first.'); box.focus(); return; }
  go.disabled = true; go.textContent = 'Checking';
  lastEnquiry = box.value;
  result.replaceChildren(el('p', 'Reading the enquiry. This can take a few seconds.', 'empty'));
  try {
    const res = await fetch('/api/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enquiry: box.value }) });
    const data = await res.json();
    res.ok ? show(data) : showError(data.error);
  } catch { showError('The connection failed. Check your internet and try again.'); }
  go.disabled = false; go.textContent = 'Check this lead';
  if (matchMedia('(max-width:820px)').matches) result.scrollIntoView({ block: 'start' });
}

$('form').onsubmit = (event) => { event.preventDefault(); check(); };
box.oninput = count;
try {
  const status = await (await fetch('/api/status')).json();
  maxChars = status.maxChars;
  notionOn = Boolean(status.notion);
  $('status').textContent = status.ai ? `${status.ai} connected` : 'Sample mode';
  $('status').classList.toggle('on', Boolean(status.ai));
  if (status.ai === 'Gemini') $('note').textContent = 'Test version: use made-up enquiries only. Google may use text sent on its free plan to improve its products.';
  for (const sample of status.samples) {
    const button = el('button', sample.label);
    button.type = 'button';
    button.onclick = () => { if (go.disabled) return; box.value = sample.enquiry; count(); check(); };
    $('samples').append(button);
  }
} catch { $('status').textContent = 'Not connected'; }
