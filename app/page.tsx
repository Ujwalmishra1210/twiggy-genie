'use client';
import { useState } from 'react';

const ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'egg', 'shellfish'];
const STEPS = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];
const TRY = ['Something spicy under ₹300', 'A light veg lunch', 'My usual'];

export default function Home() {
  const [authed, setAuthed] = useState(false);
  const [f, setF] = useState({ email: '', password: '', address: '', city: 'Bengaluru', diet: 'veg', allergens: '', budget: '500' });
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [history, setHistory] = useState<{ role: string; content: string }[]>([]);
  const [trace, setTrace] = useState<string[]>([]);
  const [cart, setCart] = useState<{ items: any[]; total: number }>({ items: [], total: 0 });
  const [pending, setPending] = useState<unknown>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [order, setOrder] = useState('');
  const [link, setLink] = useState('');
  const [speak, setSpeak] = useState(false);

  function listen() {
    const w = window as any;
    const R = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!R) return setStatus('Voice needs Chrome or Edge');
    const r = new R();
    r.lang = 'en-IN';
    r.onresult = (e: any) => { setText(e.results[0][0].transcript); setSpeak(true); };
    r.start();
  }
  function track(id: string) {
    const es = new EventSource(`/api/track?id=${id}`);
    es.onmessage = e => {
      const o = JSON.parse(e.data);
      setOrder(o.status);
      if (['DELIVERED', 'CANCELLED'].includes(o.status)) es.close();
    };
  }
  async function share() {
    const d = await (await fetch('/api/group', { method: 'POST', body: '{}' })).json();
    setLink(`${location.origin}/group/${d.code}`);
  }
  async function refresh() {
    const d = await (await fetch('/api/group')).json();
    setCart(d.cart); setPending(null);
  }
  async function save() {
    const res = await fetch('/api/auth', { method: 'PUT', body: JSON.stringify({ ...f, budget: Number(f.budget),
      allergens: f.allergens.split(',').filter(Boolean) }) });
    setStatus(res.ok ? 'Profile saved' : 'Could not save: fill every profile field');
  }

  async function auth(mode: string) {
    const res = await fetch('/api/auth', { method: 'POST', body: JSON.stringify({ ...f, mode, budget: Number(f.budget),
      allergens: f.allergens.split(',').filter(Boolean) }) });
    const d = await res.json();
    if (!res.ok) return setError(d.error);
    const me = await fetch('/api/auth');
    if (!me.ok) return setError('Could not load your profile. Log in again.');
    const p = await me.json();
    setF(x => ({ ...x, address: p.address, city: p.city, diet: p.diet, allergens: p.allergens.join(','), budget: String(p.budget) }));
    setToken(d.token); setAuthed(true); setError('');
  }

  async function send(message = text) {
    if (!message.trim() || busy) return;
    const next = [...history, { role: 'user', content: message }];
    setHistory(next); setText(''); setBusy(true); setTrace([]);
    try {
      const res = await fetch('/api/chat', { method: 'POST', body: JSON.stringify({ history: next, pending }) });
      if (!res.ok || !res.body) throw new Error();
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const lines = (buf + value).split('\n');
        buf = lines.pop()!;
        for (const e of lines.map(l => JSON.parse(l))) {
          if (e.type === 'tool') setTrace(t => [...t, `${e.name} ${JSON.stringify(e.args)}`]);
          if (e.type === 'text') setHistory(h => [...h, { role: 'assistant', content: e.text }]);
          if (e.type === 'text' && speak) speechSynthesis.speak(new SpeechSynthesisUtterance(e.text));
          if (e.type === 'order') track(e.id);
          if (e.type === 'done') { setPending(e.pending); setCart(e.cart); }
        }
      }
    } catch { setHistory(h => [...h, { role: 'assistant', content: 'Request failed. Try again.' }]); }
    setBusy(false);
  }

  const field = (k: keyof typeof f, label: string, type = 'text') => (
    <input type={type} placeholder={label} aria-label={label} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} />
  );
  const pick = (k: 'city' | 'diet', options: string[]) => (
    <select aria-label={k} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })}>
      {options.map(o => <option key={o}>{o}</option>)}
    </select>
  );
  const chosen = f.allergens.split(',').filter(Boolean);
  const profile = (
    <>
      {field('address', 'Address')}
      {pick('city', ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'])}
      {pick('diet', ['veg', 'jain', 'eggetarian', 'nonveg'])}
      <fieldset><legend>Allergies</legend>
        {ALLERGENS.map(a => <label key={a} style={{ marginRight: 10, whiteSpace: 'nowrap' }}>
          <input type="checkbox" checked={chosen.includes(a)}
            onChange={() => setF({ ...f, allergens: (chosen.includes(a) ? chosen.filter(x => x !== a) : [...chosen, a]).join(',') })} /> {a.replace('_', ' ')}
        </label>)}
      </fieldset>
      {field('budget', 'Budget ₹', 'number')}
    </>
  );

  return (
    <main>
      <h1>Twiggy Genie</h1>
      {!authed ? (
        <div className="card form">
          {field('email', 'Email', 'email')}{field('password', 'Password (8+)', 'password')}
          <button className="primary" onClick={() => auth('login')}>Log in</button>
          <details><summary>New here? Sign up</summary>
            <div className="form" style={{ marginTop: 10 }}>{profile}<button className="primary" onClick={() => auth('signup')}>Create account</button></div>
          </details>
          <p role="alert">{error}</p>
        </div>
      ) : (
        <div className="layout">
          <section className="card chat">
            <div className="log" aria-live="polite">
              {!history.length && <div className="row">{TRY.map(t => <button key={t} onClick={() => send(t)}>{t}</button>)}</div>}
              {history.map((m, i) => <div key={i} className={`msg ${m.role}`}>{m.content}</div>)}
              {busy && <small>Working…</small>}
              {trace.length > 0 && <details className="trace" open={busy}><summary>{trace.length} tool calls</summary>
                {trace.map((t, i) => <code key={i} style={{ display: 'block' }}>{t}</code>)}</details>}
              <div ref={el => el?.scrollIntoView({ block: 'nearest' })} />
            </div>
            <div className="row">
              <input value={text} placeholder="What would you like to eat?" aria-label="Message"
                onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} />
              <button className="primary" onClick={() => send()} disabled={busy}>Send</button>
              <button onClick={listen}>🎤 Speak</button>
            </div>
          </section>
          <aside className="side">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Cart</h3>
              {cart.items.map(i => <p className="line" key={i.id}><span>{i.qty} × {i.name}</span><span>₹{i.qty * i.price}</span></p>)}
              {!cart.items.length && <small>Empty</small>}
              <p className="line"><b>Total</b><b>₹{cart.total}</b></p>
              <div className="row"><button onClick={share}>Group order link</button><button onClick={refresh}>Refresh</button></div>
              <small>{link}</small>
            </div>
            {order && <div className="card"><b>Order: {order.replaceAll('_', ' ')}</b>
              <div className="steps">{STEPS.map((s, i) => <i key={s} className={i <= STEPS.indexOf(order) ? 'on' : ''} />)}</div></div>}
            <details className="card"><summary>Edit profile</summary>
              <div className="form" style={{ marginTop: 10 }}>{profile}<button onClick={save}>Save</button></div>
              <small aria-live="polite">{status}</small>
            </details>
            <details className="card"><summary>Your MCP token</summary><code style={{ overflowWrap: 'anywhere' }}>{token}</code></details>
          </aside>
        </div>
      )}
    </main>
  );
}
