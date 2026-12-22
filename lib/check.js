// Checks the AI's answer before anyone sees it. Any doubt goes to a person.
const DECISIONS = ['qualified', 'nurture', 'human'];
export const FACTS = ['need', 'budget', 'authority', 'timeline'];
// A reply must not promise a result or a date. These words are a warning sign.
export const PROMISE = /\b(definitely|certainly|guarantee\w*|promise\w*|we will deliver|will be (ready|live|done)|within (your|the|\w+) (days?|weeks?|months?|timeline|timeframe|deadline))\b/i;
const plain = (s) => String(s).toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

export function checkAnswer(answer, enquiry) {
  if (!answer || !DECISIONS.includes(answer.decision)) throw new Error('Unexpected answer from the AI');
  const source = plain(enquiry);
  const proof = {};
  const removed = [];
  for (const fact of FACTS) {
    const quote = String(answer.proof?.[fact] ?? '').trim();
    const found = quote !== '' && source.includes(plain(quote));
    proof[fact] = found ? quote : '';
    if (quote && !found) removed.push(fact);
  }
  let { decision } = answer;
  let reason = String(answer.reason ?? '').trim();
  if (decision === 'qualified' && !(proof.need && (proof.budget || proof.timeline))) {
    decision = 'human';
    reason = 'The enquiry does not clearly show a need together with a budget or a timeline, so a person should read it.';
  }
  return {
    decision, reason, proof, removed,
    missing: (Array.isArray(answer.missing) ? answer.missing : []).map(String).slice(0, 3),
    reply: String(answer.reply ?? '').trim(),
    replyWarning: PROMISE.test(String(answer.reply ?? '')),
  };
}
