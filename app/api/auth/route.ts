import { z } from 'zod';
import { pool } from '../../../lib/db';
import { CITIES, signup, login, cookieToken, userFromToken } from '../../../lib/auth';

const Creds = z.object({ email: z.string().email().toLowerCase(), password: z.string().min(8) });
const Signup = Creds.extend({
  address: z.string().min(3), city: z.string().refine(c => c in CITIES),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']),
  allergens: z.array(z.string()).default([]), budget: z.number().int().positive(),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const parsed = (body.mode === 'signup' ? Signup : Creds).safeParse(body);
  if (!parsed.success) return Response.json({ error: 'Check your details (password: 8+ characters)' }, { status: 400 });
  try {
    const token = body.mode === 'signup' ? await signup(parsed.data as z.infer<typeof Signup>)
      : await login(parsed.data.email, parsed.data.password);
    if (!token) return Response.json({ error: 'Wrong email or password' }, { status: 401 });
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    return Response.json({ token }, { headers: {
      'set-cookie': `session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${secure}` } });
  } catch {
    return Response.json({ error: 'Could not create account (email already used?)' }, { status: 400 });
  }
}

const Profile = Signup.pick({ address: true, city: true, diet: true, allergens: true, budget: true });

// The saved profile fills the edit form, so saving cannot erase allergies with defaults
export async function GET(req: Request) {
  const u = await userFromToken(cookieToken(req) ?? '');
  if (!u) return Response.json({ error: 'Log in first' }, { status: 401 });
  const { rows: [p] } = await pool.query('select address,city,diet,allergens,budget from users where id=$1', [u.id]);
  return Response.json(p);
}

export async function PUT(req: Request) {
  const u = await userFromToken(cookieToken(req) ?? '');
  if (!u) return Response.json({ error: 'Log in first' }, { status: 401 });
  const p = Profile.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: 'Check your details' }, { status: 400 });
  const d = p.data;
  await pool.query('update users set address=$1,city=$2,lat=$3,lng=$4,diet=$5,allergens=$6,budget=$7 where id=$8',
    [d.address, d.city, ...CITIES[d.city], d.diet, d.allergens, d.budget, u.id]);
  return Response.json({ ok: true });
}
