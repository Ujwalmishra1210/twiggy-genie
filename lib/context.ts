import { pool } from './db';
import type { User } from './guard';

// Time, weather and past orders, used only for suggestions
export async function context(u: User) {
  const time = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', hour: '2-digit', minute: '2-digit' });
  let weather = 'unknown';
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${u.lat}&longitude=${u.lng}&current=temperature_2m,rain`,
      { signal: AbortSignal.timeout(2000) });
    const { current: c } = await r.json();
    weather = `${c.temperature_2m}°C, rain ${c.rain} mm`;
  } catch { /* suggestions work without weather */ }
  const { rows } = await pool.query(
    'select items from orders where user_id=$1 and not cancelled order by placed_at desc limit 3', [u.id]);
  return `Now ${time} IST, weather ${weather}. Use these only when suggesting.
Recent orders (newest first): ${JSON.stringify(rows.map(r => r.items))}. For "my usual", add those dish ids.`;
}
