import { cookieToken, userFromToken } from '../../../lib/auth';
import { trackOrder } from '../../../lib/orders';

export const maxDuration = 60;

export async function GET(req: Request) {
  const u = await userFromToken(cookieToken(req) ?? '');
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!u || !/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 401 });
  const enc = new TextEncoder();
  let timer: ReturnType<typeof setInterval>;
  return new Response(new ReadableStream({
    start(c) {
      let ticks = 0;
      const push = async () => {
        try {
          c.enqueue(enc.encode(`data: ${JSON.stringify(await trackOrder(u, id))}\n\n`));
          if (++ticks >= 10) { clearInterval(timer); c.close(); } // browser reconnects by itself
        } catch { clearInterval(timer); }
      };
      push();
      timer = setInterval(push, 5000);
    },
    cancel() { clearInterval(timer); },
  }), { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' } });
}
