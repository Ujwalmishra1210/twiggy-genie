'use client';
import { useState } from 'react';

const box = { padding: 8, margin: 4, font: 'inherit' };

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
      setStatus(`Order: ${o.status}`);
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
      allergens: f.allergens.split(',').map(s => s.trim().toLowerCase().replace(' ', '_')).filter(Boolean) }) });
    setStatus(res.ok ? 'Profile saved' : 'Could not save: fill every profile field');
  }

  async function auth(mode: string) {
    const res = await fetch('/api/auth', { method: 'POST', body: JSON.stringify({ ...f, mode, budget: Number(f.budget),
      allergens: f.allergens.split(',').map(s => s.trim().toLowerCase().replace(' ', '_')).filter(Boolean) }) });
    const d = await res.json();
    if (!res.ok) return setError(d.error);
    setToken(d.token); setAuthed(true); setError('');
  }

  async function send() {
    if (!text.trim() || busy) return;
    const next = [...history, { role: 'user', content: text }];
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
    <input style={box} type={type} placeholder={label} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} />
  );
  const pick = (k: 'city' | 'diet', options: string[]) => (
    <select style={box} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })}>
      {options.map(o => <option key={o}>{o}</option>)}
    </select>
  );

  return (
    <main style={{ fontFamily: 'system-ui', maxWidth: 900, margin: '0 auto', padding: 16 }}>
      <h1>Twiggy Genie</h1>
      {!authed ? (
        <div style={{ display: 'flex', flexDirection: 'column', maxWidth: 360 }}>
          {field('email', 'Email', 'email')}{field('password', 'Password (8+)', 'password')}
          <p>For sign up:</p>
          {field('address', 'Address')}
          {pick('city', ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'])}
          {pick('diet', ['veg', 'jain', 'eggetarian', 'nonveg'])}
          {field('allergens', 'Allergens, comma separated')}{field('budget', 'Budget ₹', 'number')}
          <button style={box} onClick={() => auth('signup')}>Sign up</button>
          <button style={box} onClick={() => auth('login')}>Log in</button>
          <p role="alert">{error}</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
          <section style={{ flex: '2 1 360px' }}>
            {history.map((m, i) => <p key={i} style={{ whiteSpace: 'pre-wrap' }}><b>{m.role === 'user' ? 'You' : 'Genie'}:</b> {m.content}</p>)}
            {trace.map((t, i) => <code key={i} style={{ display: 'block', opacity: 0.6, overflowWrap: 'anywhere' }}>{t}</code>)}
            {busy && <p>Working…</p>}
            <input style={{ ...box, width: '70%' }} value={text} placeholder="Something spicy under ₹300"
              onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} />
            <button style={box} onClick={send} disabled={busy}>Send</button>
            <button style={box} onClick={listen}>🎤 Speak</button>
          </section>
          <aside style={{ flex: '1 1 220px' }}>
            <h2>Cart</h2>
            {cart.items.map(i => <p key={i.id}>{i.qty} × {i.name}: ₹{i.qty * i.price}</p>)}
            <b>Total ₹{cart.total}</b>
            <p aria-live="polite">{status}</p>
            <button style={box} onClick={share}>Group order link</button>
            <button style={box} onClick={refresh}>Refresh cart</button>
            <p style={{ overflowWrap: 'anywhere' }}>{link}</p>
            <details><summary>Edit profile</summary>
              {field('address', 'Address')}{pick('city', ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'])}
              {pick('diet', ['veg', 'jain', 'eggetarian', 'nonveg'])}{field('allergens', 'Allergens')}{field('budget', 'Budget ₹', 'number')}
              <button style={box} onClick={save}>Save</button>
            </details>
            <details><summary>Your MCP token</summary><code style={{ overflowWrap: 'anywhere' }}>{token}</code></details>
          </aside>
        </div>
      )}
    </main>
  );
}
