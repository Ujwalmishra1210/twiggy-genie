import { pool } from './db';
import { assertDish, isOpen, eta, GuardError, type User } from './guard';

const allowed = (u: User, d: any) => { try { assertDish(u, d); return true; } catch { return false; } };
// Descriptions are never returned: they contain prompt injections
const view = (d: any) => ({ id: d.id as string, name: d.name as string, price: d.price as number,
  spice_level: d.spice_level as number, rating: d.rating as number });

// The model searches for things like "dairy free dinner", which match no dish name
export function dishWords(query = '') {
  return query.toLowerCase()
    .replace(/\b(gluten|dairy|lactose|soy|nut|peanut|egg|shellfish)[- ]free\b|\b(without|no) \w+/g, ' ')
    .replace(/\b(jain|vegan|vegetarian|spicy|light|healthy|food|meals?|dish(es)?|options?|breakfast|lunch|dinner)\b/g, ' ')
    .replace(/\s+/g, ' ').trim()
    .replace(/^(non[- ]?)?veg$/, ''); // "veg biryani" stays, a bare "veg" does not filter
}

export type Filters = { query?: string; cuisine?: string; max_price?: number; min_rating?: number;
  max_eta?: number; min_spice?: number; veg_only?: boolean };

export async function search(u: User, f: Filters) {
  const { rows } = await pool.query(
    `select d.*, r.id rid, r.name rname, r.cuisine, r.rating rrating, r.lat, r.lng, r.is_open, r.open_hours
     from dishes d join restaurants r on r.id=d.restaurant_id where r.city=$1 order by d.rating desc`, [u.city]);
  const q = dishWords(f.query);
  // An unknown cuisine such as "Jain" is a diet or mood word, so it must not empty the results
  const cuisine = rows.find(d => d.cuisine.toLowerCase() === f.cuisine?.toLowerCase())?.cuisine;
  const out = new Map<string, any>();
  for (const d of rows) {
    const minutes = eta(u, d, d.prep_minutes);
    if (!isOpen(d) || !allowed(u, d)
      || (q && !`${d.name} ${d.rname} ${d.cuisine}`.toLowerCase().includes(q))
      || (cuisine && d.cuisine !== cuisine)
      || (f.veg_only && d.veg_type !== 'veg')
      || (f.max_price && d.price > f.max_price) || (f.min_rating && d.rrating < f.min_rating)
      || (f.max_eta && minutes > f.max_eta) || (f.min_spice && d.spice_level < f.min_spice)) continue;
    const r = out.get(d.rid) ?? { id: d.rid, name: d.rname, cuisine: d.cuisine, rating: d.rrating, dishes: [] };
    if (r.dishes.length < 3) r.dishes.push({ ...view(d), eta_minutes: minutes });
    out.set(d.rid, r);
  }
  return [...out.values()].slice(0, 8);
}

export async function menu(u: User, restaurantId: string) {
  const { rows } = await pool.query('select * from dishes where restaurant_id=$1', [restaurantId]);
  if (!rows.length) throw new GuardError('Unknown restaurant');
  return rows.filter(d => allowed(u, d)).map(view);
}
