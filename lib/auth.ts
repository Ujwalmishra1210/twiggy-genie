import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { pool } from './db';
import type { User } from './guard';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export const CITIES: Record<string, [number, number]> = {
  Bengaluru: [12.9716, 77.5946], Mumbai: [19.076, 72.8777], Delhi: [28.6139, 77.209],
  Hyderabad: [17.385, 78.4867], Chennai: [13.0827, 80.2707], Pune: [18.5204, 73.8567] };

export async function createTestUser(p: { diet: string; allergens: string[]; city: string; budget: number }) {
  const token = randomBytes(32).toString('hex');
  const [lat, lng] = CITIES[p.city];
  await pool.query(
    'insert into users(token_hash,diet,allergens,city,lat,lng,budget) values($1,$2,$3,$4,$5,$6,$7)',
    [sha(token), p.diet, p.allergens, p.city, lat, lng, p.budget]);
  return token;
}

export async function userFromRequest(req: Request): Promise<User | undefined> {
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (token) return userFromToken(token);
}

export async function userFromToken(token: string): Promise<(User & { budget: number }) | undefined> {
  const { rows } = await pool.query('select id,diet,allergens,city,lat,lng,budget from users where token_hash=$1', [sha(token)]);
  return rows[0];
}

const scrypt = (pw: string, salt: string) => scryptSync(pw, salt, 32);
export const cookieToken = (req: Request) => req.headers.get('cookie')?.match(/(?:^|; )session=([a-f0-9]{64})/)?.[1];

export async function signup(p: { email: string; password: string; address: string; diet: string;
  allergens: string[]; city: string; budget: number }) {
  const salt = randomBytes(16).toString('hex');
  const token = randomBytes(32).toString('hex');
  const [lat, lng] = CITIES[p.city];
  await pool.query(
    `insert into users(email,password_hash,token_hash,diet,allergens,city,lat,lng,budget,address)
     values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [p.email, `${salt}:${scrypt(p.password, salt).toString('hex')}`, sha(token), p.diet, p.allergens,
      p.city, lat, lng, p.budget, p.address]);
  return token;
}

export async function login(email: string, password: string) {
  const { rows: [u] } = await pool.query('select id,password_hash from users where email=$1', [email]);
  if (!u) return;
  const [salt, hash] = u.password_hash.split(':');
  if (!timingSafeEqual(scrypt(password, salt), Buffer.from(hash, 'hex'))) return;
  const token = randomBytes(32).toString('hex');
  await pool.query('update users set token_hash=$1 where id=$2', [sha(token), u.id]);
  return token;
}
