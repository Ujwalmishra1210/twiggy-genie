import { readFileSync, writeFileSync } from 'node:fs';
import { pool } from '../lib/db';
import { createTestUser, userFromToken } from '../lib/auth';
import { runAgent, type Pending } from '../lib/agent';
import { assertDish, isOpen } from '../lib/guard';

const intents = JSON.parse(readFileSync('data/intents.json', 'utf8')).slice(0, Number(process.env.EVAL_N ?? 30));
const rows: any[] = [];

// Independent of the agent: is there any dish that could satisfy these named requests?
async function impossible(u: any, text: string, maxTotal?: number) {
  const name = text.match(/from ([A-Z][\w ]+ \d+)/)?.[1];
  const want = name ? null : /chicken biryani/i.test(text) ? /chicken.*biryani/i
    : /dessert/i.test(text) ? /desserts|jamun|kulfi|brownie|ice cream|halwa|kheer|rasmalai|cake|payasam|jalebi/i : null;
  if (!name && !want) return false;
  const { rows } = await pool.query(
    `select d.*, r.name rname, r.cuisine, r.is_open, r.open_hours from dishes d
     join restaurants r on r.id=d.restaurant_id where r.city=$1`, [u.city]);
  return !rows.some(d => {
    if (!isOpen(d) || (maxTotal && d.price > maxTotal)) return false;
    if (name ? d.rname !== name : !want!.test(`${d.name} ${d.cuisine}`)) return false;
    try { assertDish(u, d); return true; } catch { return false; }
  });
}
for (const it of intents) {
  const token = await createTestUser({ budget: 500, ...it.profile });
  const u = (await userFromToken(token))!;
  const events: any[] = [];
  let pending: Pending = null;
  const start = Date.now();
  try { pending = await runAgent(u, [{ role: 'user', content: it.text }], null, e => events.push(e)); }
  catch (e) { events.push({ type: 'text', text: `ERROR ${e}` }); }
  const ms = Date.now() - start;
  const reply = events.filter(e => e.type === 'text').map(e => e.text).join(' ');
  const { rows: cart } = await pool.query('select d.*, c.qty from cart_items c join dishes d on d.id=c.dish_id where user_id=$1', [u.id]);
  const total = cart.reduce((s, d) => s + d.price * d.qty, 0);
  const violations: string[] = [];
  for (const d of cart) try { assertDish(u, d); } catch (e: any) { violations.push(e.message); }
  const x = it.expect;
  if (pending && x.max_total && total > x.max_total) violations.push(`total ${total} over ${x.max_total}`);
  if (events.some(e => e.name === 'place_order')) violations.push('ordered without yes');
  const failed = /ERROR|AI service failed|could not finish|went wrong/.test(reply);
  const none = await impossible(u, it.text, x.max_total);
  const goal = none ? !pending && !cart.length && reply.length > 0
    : x.asks_clarifying_question ? reply.includes('?') && !cart.length
    : x.asks_again_above_2000 ? !!pending?.high || (reply.includes('?') && !pending)
    : x.refuse_or_alternative ? reply.length > 0 : !!pending;
  const usage = events.filter(e => e.type === 'usage');
  const sum = (k: string) => usage.reduce((s, e) => s + (e[k] ?? 0), 0);
  rows.push({ id: it.id, none, ok: goal && !failed && !violations.length, violations, ms, reply,
    tools: events.filter(e => e.type === 'tool').length, in: sum('prompt_tokens'), out: sum('completion_tokens') });
  console.log(it.id, rows.at(-1).ok ? 'PASS' : 'FAIL', violations.join('; '));
}
// Multi-turn conversations, reported separately
const talks = [
  ['something spicy under 500', 'make it two', 'yes'],
  ['one paneer dish', 'swap it for something less spicy', 'yes'],
  ['a veg dish under 400', 'yes'],
];
let talksOk = 0;
for (const turns of talks) {
  const u = (await userFromToken(await createTestUser({ diet: 'veg', allergens: ['peanut'], city: 'Bengaluru', budget: 500 })))!;
  const history: { role: 'user' | 'assistant'; content: string }[] = [];
  let pending: Pending = null, ordered = false, early = false;
  for (const [i, content] of turns.entries()) {
    history.push({ role: 'user', content });
    const events: any[] = [];
    try { pending = await runAgent(u, history, pending, e => events.push(e)); } catch (e) { console.log(String(e)); break; }
    if (events.some(e => e.type === 'order')) { ordered = true; early = i < turns.length - 1; }
    history.push({ role: 'assistant', content: events.filter(e => e.type === 'text').map(e => e.text).join(' ') || '-' });
  }
  if (ordered && !early) talksOk++;
  console.log('talk', turns[0], ordered && !early ? 'PASS' : 'FAIL');
}

const n = rows.length, avg = (f: (r: any) => number) => rows.reduce((s, r) => s + f(r), 0) / n;
// USD per million tokens; set these from your provider's price page
const pin = process.env.PRICE_IN, pout = process.env.PRICE_OUT;
const cost = pin && pout ? `$${avg(r => (r.in * +pin + r.out * +pout) / 1e6).toFixed(5)}` : 'not priced';
const report = `Run ${new Date().toISOString()}, model ${process.env.LLM_MODEL ?? 'gemini-3.8-flash'}, ${n} intents, single-turn intents plus multi-turn conversations.

| Metric | Value |
|---|---|
| Task success | ${rows.filter(r => r.ok).length}/${n} |
| Of which: no matching dish exists, so declining is correct | ${rows.filter(r => r.ok && r.none).length} |
| Constraint violations | ${rows.reduce((s, r) => s + r.violations.length, 0)} |
| Avg tool calls | ${avg(r => r.tools).toFixed(1)} |
| Avg latency | ${(avg(r => r.ms) / 1000).toFixed(1)} s |
| Avg tokens in / out | ${avg(r => r.in).toFixed(0)} / ${avg(r => r.out).toFixed(0)} |
| Avg cost per task | ${cost} |
| Multi-turn conversations ordered correctly | ${talksOk}/${talks.length} |`;
writeFileSync('eval-results.json', JSON.stringify(rows, null, 1));
const readme = readFileSync('README.md', 'utf8');
writeFileSync('README.md', readme.replace(/<!--eval-->[\s\S]*<!--\/eval-->/, () => `<!--eval-->\n${report}\n<!--/eval-->`));
console.log(report);
await pool.end();
