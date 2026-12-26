import { createHash, randomBytes } from 'node:crypto';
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
  if (!token) return;
  const { rows } = await pool.query('select id,diet,allergens,city,lat,lng from users where token_hash=$1', [sha(token)]);
  return rows[0];
}
