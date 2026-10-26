"use client";
import { useState, type FormEvent } from 'react';

type Citation = { id: string; title: string; url: string; page: number; reviewed_at: string; excerpt: string };
type Message = { role: 'user' | 'assistant'; text: string; citations?: Citation[] };
export default function LawBot() {
  const [question, setQuestion] = useState('');
  const [jurisdiction, setJurisdiction] = useState('india');
  const [consent, setConsent] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || !consent || !question.trim()) return;
    setBusy(true); setError('');
    const text = question.trim(); setQuestion('');
    setMessages(previous => [...previous, {role: 'user', text}]);
    try {
      const response = await fetch('/api/chat', {method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({question: text, jurisdiction, consent}), signal: AbortSignal.timeout(70000)});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to retrieve an answer.');
      setMessages(previous => [...previous, {role: 'assistant', text: data.reply, citations: data.citations}]);
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to retrieve an answer.'); }
    finally { setBusy(false); }
  }
  return <section className="mx-auto w-full max-w-3xl p-6 space-y-5">
    <h1 className="text-3xl font-semibold">Legal information, with sources</h1>
    <p>Explore reviewed legal documents for your jurisdiction. This assistant provides information and does not replace a lawyer.</p>
    <label className="block">Jurisdiction <input className="border rounded p-2" value={jurisdiction} onChange={e => setJurisdiction(e.target.value)} maxLength={80} disabled={busy}/></label>
    <label className="flex gap-2"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} disabled={busy}/>I agree to send my question to the configured AI providers. I will avoid identifying details.</label>
    <div className="space-y-4" role="log" aria-live="polite">{messages.map((m, i) => <article className="rounded border p-4" key={i}>
      <strong>{m.role === 'user' ? 'You' : 'SafeSupportAI'}</strong><p className="whitespace-pre-wrap">{m.text}</p>
      {m.citations?.map(c => <details className="mt-2" key={c.id}><summary>{c.title} · p. {c.page} · [{c.id}]</summary>
        <p>Source reviewed {c.reviewed_at}</p><a className="underline" href={c.url} target="_blank" rel="noopener noreferrer">Open source</a><blockquote className="whitespace-pre-wrap border-l pl-3">{c.excerpt}</blockquote></details>)}
    </article>)}</div>
    {error && <p role="alert">{error}</p>}
    <form onSubmit={send} className="flex gap-3"><textarea className="border rounded p-3 flex-1" aria-label="Legal question" value={question} onChange={e => setQuestion(e.target.value)} maxLength={4000} required/>
      <button className="rounded bg-teal-800 text-white px-5 disabled:opacity-50" disabled={busy || !consent || !jurisdiction.trim()}>{busy ? 'Finding sources…' : 'Ask'}</button></form>
    <button className="underline" disabled={busy} onClick={() => {setMessages([]); setError('');}}>Clear conversation</button>
  </section>;
}
