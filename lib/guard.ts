export type Diet = 'veg' | 'jain' | 'eggetarian' | 'nonveg';
export type User = { id: string; diet: Diet; allergens: string[]; city: string; lat: number; lng: number };
export class GuardError extends Error {}

// "Peanuts", "tree nuts" and "milk" must match the dataset's names
const ALIASES: Record<string, string> = { peanuts: 'peanut', groundnut: 'peanut', groundnuts: 'peanut', milk: 'dairy',
  lactose: 'dairy', wheat: 'gluten', soya: 'soy', soybean: 'soy', eggs: 'egg', tree_nuts: 'tree_nut', nut: 'tree_nut',
  cashew: 'tree_nut', cashews: 'tree_nut', almond: 'tree_nut', almonds: 'tree_nut', prawn: 'shellfish', prawns: 'shellfish', shrimp: 'shellfish' };
export function allergenNames(list: string[]) {
  return list.flatMap(raw => {
    const k = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
    return k === 'nuts' || k === 'nut' ? ['peanut', 'tree_nut'] : [ALIASES[k] ?? k];
  });
}

export function assertDish(u: User, d: { name: string; veg_type: string; jain_friendly: boolean; allergens: string[] }) {
  const hit = d.allergens.filter(a => allergenNames(u.allergens).includes(a));
  if (hit.length) throw new GuardError(`${d.name} contains your allergen: ${hit.join(', ')}`);
  const ok = u.diet === 'nonveg'
    || (u.diet === 'eggetarian' && d.veg_type !== 'nonveg')
    || (u.diet === 'veg' && d.veg_type === 'veg')
    || (u.diet === 'jain' && d.veg_type === 'veg' && d.jain_friendly);
  if (!ok) throw new GuardError(`${d.name} does not fit a ${u.diet} diet`);
}

export function isOpen(r: { is_open: boolean; open_hours: string }, now = new Date()) {
  if (!r.is_open) return false;
  const t = now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false }).slice(0, 5);
  const [from, to] = r.open_hours.split('-');
  return from <= to ? t >= from && t < to : t >= from || t < to;
}

// Assumption: 20 km/h city travel on straight-line distance
export function eta(u: User, r: { lat: number; lng: number }, prep: number) {
  const rad = Math.PI / 180;
  const x = (r.lng - u.lng) * rad * Math.cos(((r.lat + u.lat) / 2) * rad);
  const km = 6371 * Math.hypot(x, (r.lat - u.lat) * rad);
  return Math.ceil(prep + (km / 20) * 60);
}
