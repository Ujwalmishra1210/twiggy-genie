'use client';
import { use, useEffect, useState } from 'react';

export default function Group({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const [data, setData] = useState<any>({ restaurants: [], cart: { items: [], total: 0 } });
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const load = async () => {
    const d = await (await fetch(`/api/group?code=${code}&q=${encodeURIComponent(q)}`)).json();
    d.error ? setError(d.error) : setData(d);
  };
  useEffect(() => { load(); }, []);
  const add = async (dish_id: string) => {
    const d = await (await fetch('/api/group', { method: 'POST', body: JSON.stringify({ code, dish_id }) })).json();
    setError(d.error ?? '');
    if (d.cart) setData((x: any) => ({ ...x, cart: d.cart }));
  };
  return (
    <main style={{ fontFamily: 'system-ui', maxWidth: 600, margin: '0 auto', padding: 16 }}>
      <h1>Group order</h1>
      <input value={q} placeholder="Dish or restaurant" onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && load()} />
      <button onClick={load}>Search</button>
      <p role="alert">{error}</p>
      {data.restaurants.map((r: any) => <section key={r.id}><h3>{r.name}</h3>
        {r.dishes.map((d: any) => <p key={d.id}>{d.name} ₹{d.price} <button onClick={() => add(d.id)}>Add</button></p>)}</section>)}
      <h2>Shared cart: ₹{data.cart.total}</h2>
      {data.cart.items.map((i: any) => <p key={i.id}>{i.qty} × {i.name}</p>)}
    </main>
  );
}
