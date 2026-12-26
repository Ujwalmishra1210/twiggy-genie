import { z } from 'zod';
import { cookieToken, userFromToken } from '../../../lib/auth';
import { runAgent } from '../../../lib/agent';
import { viewCart } from '../../../lib/orders';

export const maxDuration = 60;
const Body = z.object({
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(4000) })).min(1).max(60),
  pending: z.object({ id: z.string().uuid(), high: z.boolean() }).nullable(),
});

export async function POST(req: Request) {
  const token = cookieToken(req);
  const u = token && await userFromToken(token);
  if (!u) return Response.json({ error: 'Log in first' }, { status: 401 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: 'Bad request' }, { status: 400 });
  const enc = new TextEncoder();
  return new Response(new ReadableStream({
    async start(c) {
      const emit = (e: object) => c.enqueue(enc.encode(JSON.stringify(e) + '\n'));
      try {
        const pending = await runAgent(u, body.data.history, body.data.pending, emit);
        emit({ type: 'done', pending, cart: await viewCart(u) });
      } catch (e) {
        console.error(e);
        emit({ type: 'text', text: 'Something went wrong.' });
      }
      c.close();
    },
  }), { headers: { 'content-type': 'application/x-ndjson' } });
}
