import { randomBytes } from 'node:crypto';
import { pool } from '../../../lib/db';
import { cookieToken, userFromToken } from '../../../lib/auth';
import { search } from '../../../lib/catalog';
import { addToCart, viewCart } from '../../../lib/orders';
import { GuardError } from '../../../lib/guard';

async function host(code: string) {
  const { rows: [u] } = await pool.query(
    `select u.id,u.diet,u.allergens,u.city,u.lat,u.lng from group_links g join users u on u.id=g.user_id
     where g.code=$1 and g.expires_at>now()`, [code]);
  return u;
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const code = q.get('code');
  const u = code ? await host(code) : await userFromToken(cookieToken(req) ?? '');
  if (!u) return Response.json({ error: 'Invalid link or session' }, { status: 401 });
  const cart = await viewCart(u);
  return Response.json({ cart, restaurants: code ? await search(u, { query: q.get('q') ?? undefined }) : [] });
}

// POST {} creates a link (host). POST {code, dish_id} adds one item (friend).
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  if (!b.code) {
    const me = await userFromToken(cookieToken(req) ?? '');
    if (!me) return Response.json({ error: 'Log in first' }, { status: 401 });
    const code = randomBytes(12).toString('hex');
    await pool.query(`insert into group_links values($1,$2,now()+interval '2 hours')`, [code, me.id]);
    return Response.json({ code });
  }
  const u = await host(String(b.code));
  if (!u) return Response.json({ error: 'Link expired' }, { status: 401 });
  try {
    const qty = (await viewCart(u)).items.find(i => i.id === b.dish_id)?.qty ?? 0;
    await addToCart(u, String(b.dish_id), qty + 1);
    return Response.json({ cart: await viewCart(u) });
  } catch (e) {
    return Response.json({ error: e instanceof GuardError ? e.message : 'Could not add' }, { status: 400 });
  }
}
