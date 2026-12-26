import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertDish, isOpen, type User } from '../lib/guard';
import { limits } from '../lib/agent';

const u: User = { id: 'x', diet: 'veg', allergens: ['peanut'], city: 'Pune', lat: 0, lng: 0 };
const dish = { name: 'd', veg_type: 'veg', jain_friendly: false, allergens: [] as string[] };

test('allergen and diet are blocked', () => {
  assert.throws(() => assertDish(u, { ...dish, allergens: ['peanut'] }));
  assert.throws(() => assertDish(u, { ...dish, veg_type: 'egg' }));
  assert.throws(() => assertDish({ ...u, diet: 'jain' }, dish));
  assertDish(u, dish);
});
test('closed and overnight hours', () => {
  const at = (t: string) => new Date(`2026-12-27T${t}:00+05:30`);
  const r = { is_open: true, open_hours: '18:00-02:00' };
  assert.equal(isOpen(r, at('01:00')), true);
  assert.equal(isOpen(r, at('12:00')), false);
  assert.equal(isOpen({ ...r, is_open: false }, at('20:00')), false);
});
test('limits stated in chat', () => {
  const l = limits(u, [{ role: 'user', content: 'under 300 in 30 minutes, I am allergic to soy' }]);
  assert.equal(l.maxTotal, 300);
  assert.equal(l.maxEta, 30);
  assert.ok(l.user.allergens.includes('soy'));
});
