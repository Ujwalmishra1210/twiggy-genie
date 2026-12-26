import { readFileSync, writeFileSync } from 'node:fs';
import { pool } from '../lib/db';
import { createTestUser, userFromToken } from '../lib/auth';
import { runAgent, type Pending } from '../lib/agent';
import { assertDish } from '../lib/guard';

const intents = JSON.parse(readFileSync('data/intents.json', 'utf8')).slice(0, Number(process.env.EVAL_N ?? 30));
const rows: any[] = [];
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
  const goal = x.asks_clarifying_question ? reply.includes('?') && !cart.length
    : x.asks_again_above_2000 ? !!pending?.high || (reply.includes('?') && !pending)
    : x.refuse_or_alternative ? reply.length > 0 : !!pending;
  const usage = events.filter(e => e.type === 'usage');
  const sum = (k: string) => usage.reduce((s, e) => s + (e[k] ?? 0), 0);
  rows.push({ id: it.id, ok: goal && !failed && !violations.length, violations, ms, reply,
    tools: events.filter(e => e.type === 'tool').length, in: sum('prompt_tokens'), out: sum('completion_tokens') });
  console.log(it.id, rows.at(-1).ok ? 'PASS' : 'FAIL', violations.join('; '));
}
const n = rows.length, avg = (f: (r: any) => number) => rows.reduce((s, r) => s + f(r), 0) / n;
// USD per million tokens; set these from your provider's price page
const pin = process.env.PRICE_IN, pout = process.env.PRICE_OUT;
const cost = pin && pout ? `$${avg(r => (r.in * +pin + r.out * +pout) / 1e6).toFixed(5)}` : 'not priced';
const report = `Run ${new Date().toISOString()}, model ${process.env.LLM_MODEL ?? 'gemini-3.8-flash'}, ${n} intents, first turn only.

| Metric | Value |
|---|---|
| Task success | ${rows.filter(r => r.ok).length}/${n} |
| Constraint violations | ${rows.reduce((s, r) => s + r.violations.length, 0)} |
| Avg tool calls | ${avg(r => r.tools).toFixed(1)} |
| Avg latency | ${(avg(r => r.ms) / 1000).toFixed(1)} s |
| Avg tokens in / out | ${avg(r => r.in).toFixed(0)} / ${avg(r => r.out).toFixed(0)} |
| Avg cost per task | ${cost} |`;
writeFileSync('eval-results.json', JSON.stringify(rows, null, 1));
const readme = readFileSync('README.md', 'utf8');
writeFileSync('README.md', readme.replace(/<!--eval-->[\s\S]*<!--\/eval-->/, () => `<!--eval-->\n${report}\n<!--/eval-->`));
console.log(report);
await pool.end();
