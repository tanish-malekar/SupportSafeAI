"use client";
import { useState, type FormEvent } from 'react';
import SafetyNote from '@/components/SafetyNote';
import SignInPrompt from '@/components/SignInPrompt';
import Warmup from '@/components/Warmup';

type Citation = { id: string; title: string; url: string; page: number; reviewed_at: string; excerpt: string };
type Step = { from: string; relation: string; to: string };
type Related = { section_id: string; label: string; heading: string; repealed: boolean; path: Step[] };
type Message = { role: 'user' | 'assistant'; text: string; citations?: Citation[]; related?: Related[] };

const EXAMPLES = [
  'What protection does the DV Act give against being thrown out of the shared household?',
  'What is the punishment for stalking?',
  'How much maternity leave am I entitled to?',
];

// Replace chunk ids in the answer with readable numbers that match the source list.
function numbered(message: Message) {
  return (message.citations ?? []).reduce((text, c, i) => text.replaceAll(`[${c.id}]`, `[${i + 1}]`), message.text);
}

export default function LawBot() {
  const [question, setQuestion] = useState('');
  const [consent, setConsent] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || !consent || !question.trim()) return;
    setBusy(true);
    setError('');
    const text = question.trim();
    setQuestion('');
    setMessages((previous) => [...previous, { role: 'user', text }]);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text, jurisdiction: 'india', consent }), signal: AbortSignal.timeout(90000),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to retrieve an answer.');
      setMessages((previous) => [...previous,
        { role: 'assistant', text: data.reply, citations: data.citations, related: data.related }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to retrieve an answer.');
      setQuestion(text);
      setMessages((previous) => previous.slice(0, -1));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-3xl space-y-5 p-4 sm:p-6">
      <Warmup />
      <h1 className="text-2xl font-semibold sm:text-3xl">Legal information, with sources</h1>
      <p>Ask about Indian law on domestic violence, dowry, workplace harassment, maternity, online abuse and criminal
        procedure. This is information, not a substitute for a lawyer.</p>
      <SafetyNote />
      <SignInPrompt />
      <label className="flex gap-2">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={busy} />
        I agree to send my question to the configured AI providers. I will avoid identifying details.
      </label>
      {!messages.length && (
        <div className="flex flex-col items-start gap-2">
          {EXAMPLES.map((example) => (
            <button key={example} type="button" onClick={() => setQuestion(example)}
              className="rounded-full border px-4 py-2 text-left text-sm">{example}</button>
          ))}
        </div>
      )}
      <div className="space-y-4" role="log" aria-live="polite">
        {messages.map((m, i) => (
          <article className="break-words rounded border p-4" key={i}>
            <strong>{m.role === 'user' ? 'You' : 'SupportSafe'}</strong>
            <p className="whitespace-pre-wrap">{numbered(m)}</p>
            {!!m.citations?.length && <h2 className="mt-4 font-semibold">Sources</h2>}
            {m.citations?.map((c, n) => (
              <details className="mt-2" key={c.id}>
                <summary className="cursor-pointer">[{n + 1}] {c.title}</summary>
                <p className="text-sm">Page {c.page} · retrieved from India Code on {c.reviewed_at}</p>
                <a className="underline" href={c.url} target="_blank" rel="noopener noreferrer">Open the Act</a>
                <blockquote className="whitespace-pre-wrap border-l pl-3 text-sm">{c.excerpt}</blockquote>
              </details>
            ))}
            {!!m.related?.length && (
              <>
                <h2 className="mt-4 font-semibold">Connected sections</h2>
                <ul className="mt-1 space-y-2">
                  {m.related.map((r) => (
                    <li key={r.section_id} className="rounded bg-teal-50 p-2 text-sm text-teal-950 dark:bg-teal-950 dark:text-teal-50">
                      <span className="font-medium">{r.label}: {r.heading}</span>
                      <span className="block opacity-80">
                        {r.path[0]?.from}{r.path.map((s) => ` → ${s.relation} → ${s.to}`).join('')}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </article>
        ))}
      </div>
      {error && <p role="alert" className="text-red-700 dark:text-red-400">{error}</p>}
      <form onSubmit={send} className="flex flex-col gap-3 sm:flex-row">
        <textarea className="min-w-0 flex-1 rounded border bg-transparent p-3" aria-label="Legal question" value={question}
          onChange={(e) => setQuestion(e.target.value)} maxLength={4000} required />
        <button className="rounded bg-teal-800 px-5 py-3 text-white disabled:opacity-50" disabled={busy || !consent}>
          {busy ? 'Finding sources…' : 'Ask'}
        </button>
      </form>
      <button className="underline" disabled={busy} onClick={() => { setMessages([]); setError(''); }}>Clear conversation</button>
    </section>
  );
}
