import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { pool } from './db';
import { assertDish, isOpen, eta, GuardError, type User } from './guard';

// Locks the user row so cart changes and ordering cannot race
async function tx<T>(u: User, fn: (c: PoolClient) => Promise<T>) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query('select 1 from users where id=$1 for update', [u.id]);
    const out = await fn(c);
    await c.query('commit');
    return out;
  } catch (e) { await c.query('rollback'); throw e; }
  finally { c.release(); }
}

async function readCart(c: PoolClient, u: User) {
  const { rows } = await c.query(
    `select d.*, ci.qty, r.is_open, r.open_hours, r.lat, r.lng from cart_items ci
     join dishes d on d.id=ci.dish_id join restaurants r on r.id=d.restaurant_id
     where ci.user_id=$1 order by d.id`, [u.id]);
  if (!rows.length) throw new GuardError('Cart is empty');
  for (const d of rows) assertDish(u, d);
  if (!isOpen(rows[0])) throw new GuardError('Restaurant is closed');
  const items = rows.map(d => ({ id: d.id, name: d.name, qty: d.qty, price: d.price }));
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);
  const hash = createHash('sha256').update(JSON.stringify([items, u.lat, u.lng])).digest('hex');
  const minutes = eta(u, rows[0], Math.max(...rows.map(d => d.prep_minutes)));
  return { items, total, hash, minutes, restaurantId: rows[0].restaurant_id as string };
}

export const addToCart = (u: User, dishId: string, qty: number) => tx(u, async c => {
  const { rows: [d] } = await c.query(
    'select d.*, r.is_open, r.open_hours from dishes d join restaurants r on r.id=d.restaurant_id where d.id=$1', [dishId]);
  if (!d) throw new GuardError('Unknown dish');
  assertDish(u, d);
  if (!isOpen(d)) throw new GuardError('Restaurant is closed');
  const other = await c.query(
    'select 1 from cart_items ci join dishes x on x.id=ci.dish_id where ci.user_id=$1 and x.restaurant_id<>$2', [u.id, d.restaurant_id]);
  if (other.rowCount) throw new GuardError('Cart has items from another restaurant');
  await c.query(
    `insert into cart_items values($1,$2,$3) on conflict(user_id,dish_id) do update set qty=excluded.qty`, [u.id, dishId, qty]);
});

export const previewOrder = (u: User) => tx(u, async c => {
  const cart = await readCart(c, u);
  const { rows: [k] } = await c.query(
    `insert into confirmations(user_id,cart_hash,total,expires_at)
     values($1,$2,$3,now()+interval '5 minutes') returning id`, [u.id, cart.hash, cart.total]);
  return { confirmation_id: k.id as string, items: cart.items, total: cart.total,
    eta_minutes: cart.minutes, needs_extra_confirmation: cart.total > 2000 };
});

export const placeOrder = (u: User, confirmationId: string, confirmHighValue = false) => tx(u, async c => {
  const cart = await readCart(c, u);
  if (cart.total > 2000 && !confirmHighValue) throw new GuardError('Above ₹2,000: confirm again');
  const used = await c.query(
    `update confirmations set used=true where id=$1 and user_id=$2 and cart_hash=$3
     and not used and expires_at>now()`, [confirmationId, u.id, cart.hash]);
  if (!used.rowCount) throw new GuardError('Invalid or expired confirmation: preview again');
  const { rows: [o] } = await c.query(
    `insert into orders(user_id,restaurant_id,items,total,eta_minutes) values($1,$2,$3,$4,$5) returning id`,
    [u.id, cart.restaurantId, JSON.stringify(cart.items), cart.total, cart.minutes]);
  await c.query('delete from cart_items where user_id=$1', [u.id]);
  return { order_id: o.id as string, status: 'PLACED', total: cart.total };
});

export async function viewCart(u: User) {
  const { rows } = await pool.query(
    `select d.id, d.name, ci.qty, d.price from cart_items ci join dishes d on d.id=ci.dish_id
     where ci.user_id=$1 order by d.id`, [u.id]);
  return { items: rows, total: rows.reduce((s, i) => s + i.qty * i.price, 0) as number };
}

export async function removeFromCart(u: User, dishId: string) {
  await pool.query('delete from cart_items where user_id=$1 and dish_id=$2', [u.id, dishId]);
}

export async function trackOrder(u: User, orderId: string) {
  const { rows: [o] } = await pool.query(
    `select *, extract(epoch from now()-placed_at)/60 as mins from orders where id=$1 and user_id=$2`, [orderId, u.id]);
  if (!o) throw new GuardError('Order not found');
  const m = Number(o.mins);
  const status = o.cancelled ? 'CANCELLED' : m < 1 ? 'PLACED' : m < 3 ? 'ACCEPTED'
    : m < o.eta_minutes / 2 ? 'PREPARING' : m < o.eta_minutes ? 'OUT_FOR_DELIVERY' : 'DELIVERED';
  return { order_id: orderId, status, total: o.total as number, eta_minutes: o.eta_minutes as number };
}

export async function cancelOrder(u: User, orderId: string) {
  const o = await trackOrder(u, orderId);
  if (!['PLACED', 'ACCEPTED'].includes(o.status)) throw new GuardError(`Cannot cancel: ${o.status}`);
  await pool.query('update orders set cancelled=true where id=$1 and user_id=$2', [orderId, u.id]);
  return { ...o, status: 'CANCELLED' };
}
