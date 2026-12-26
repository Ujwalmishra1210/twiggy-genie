import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { pool } from '../lib/db';
import { createTestUser, userFromToken } from '../lib/auth';
import { addToCart, previewOrder, placeOrder } from '../lib/orders';
import { isOpen } from '../lib/guard';

after(() => pool.end());

async function setup() {
  const u = (await userFromToken(await createTestUser({ diet: 'nonveg', allergens: [], city: 'Bengaluru', budget: 500 })))!;
  const { rows } = await pool.query(
    `select d.id, r.is_open, r.open_hours from dishes d join restaurants r on r.id=d.restaurant_id where r.city='Bengaluru'`);
  const open = rows.find(r => isOpen(r));
  assert.ok(open, 'no restaurant is open now: run these tests in the daytime');
  await addToCart(u, open.id, 1);
  return { u, dish: open.id as string };
}

test('a confirmation id works once', async () => {
  const { u, dish } = await setup();
  const p = await previewOrder(u);
  await placeOrder(u, p.confirmation_id);
  await addToCart(u, dish, 1);
  await assert.rejects(placeOrder(u, p.confirmation_id), /confirmation/);
});
test('changing the cart invalidates it', async () => {
  const { u, dish } = await setup();
  const p = await previewOrder(u);
  await addToCart(u, dish, 2);
  await assert.rejects(placeOrder(u, p.confirmation_id), /confirmation/);
});
test('an expired id is refused', async () => {
  const { u } = await setup();
  const p = await previewOrder(u);
  await pool.query(`update confirmations set expires_at=now()-interval '1 second' where id=$1`, [p.confirmation_id]);
  await assert.rejects(placeOrder(u, p.confirmation_id), /confirmation/);
});
test('another user cannot use it', async () => {
  const a = await setup(), b = await setup();
  const p = await previewOrder(a.u);
  await assert.rejects(placeOrder(b.u, p.confirmation_id), /confirmation/);
});
