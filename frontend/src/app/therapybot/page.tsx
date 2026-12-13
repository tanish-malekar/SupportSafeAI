"use client";
import dynamic from 'next/dynamic';
import { useRef, useState, type FormEvent } from 'react';
import SafetyNote from '@/components/SafetyNote';
import SignInPrompt from '@/components/SignInPrompt';
import Warmup from '@/components/Warmup';
import { useVoice } from '@/lib/useVoice';

const Avatar = dynamic(() => import('@/components/SupportAvatar'), { ssr: false });
type Message = { role: 'user' | 'assistant'; text: string };

export default function Companion() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [expression, setExpression] = useState('calm');
  const last = useRef<{ text: string; audio: string | null } | null>(null);
  const { level, speaking, voice, speak, stop, unlock } = useVoice();

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy || !consent || !text.trim()) return;
    stop();
    unlock();
    setError('');
    setBusy(true);
    const message = text.trim();
    setText('');
    const history = messages.slice(-12).map((m) => ({ ...m, text: m.text.slice(0, 2000) }));
    setMessages((previous) => [...previous, { role: 'user', text: message }]);
    try {
      const response = await fetch('/api/companion', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, history, consent }), signal: AbortSignal.timeout(90000),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to respond.');
      setMessages((previous) => [...previous, { role: 'assistant', text: data.reply }]);
      setExpression(data.expression);
      last.current = { text: data.reply, audio: data.audio };
      if (!(await speak(data.reply, data.audio))) setError('Select Play reply to hear the answer.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to respond.');
      setText(message);
      setMessages((previous) => previous.slice(0, -1));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-3xl space-y-4 p-4 sm:p-6">
      <Warmup />
      <h1 className="text-2xl font-semibold sm:text-3xl">A space to talk</h1>
      <p>An AI emotional-support companion, not a licensed therapist.</p>
      <SafetyNote />
      <Avatar level={level} expression={expression} speaking={speaking} />
      {voice === 'browser' && <p className="text-sm" role="status">Using your browser&apos;s voice.</p>}
      {voice === 'elevenlabs' && <p className="text-sm">Voice by <a className="underline" href="https://elevenlabs.io" target="_blank" rel="noopener noreferrer">ElevenLabs</a></p>}
      <SignInPrompt />
      <label className="flex gap-2">
        <input type="checkbox" checked={consent} disabled={busy}
          onChange={(e) => { setConsent(e.target.checked); if (!e.target.checked) stop(); }} />
        I agree to send this conversation to the configured AI and voice providers. I will avoid identifying details.
      </label>
      <div role="log" aria-live="polite" className="space-y-3">
        {messages.map((m, i) => (
          <p key={i} className="whitespace-pre-wrap rounded border p-3">
            <strong>{m.role === 'user' ? 'You' : 'Companion'}: </strong>{m.text}
          </p>
        ))}
      </div>
      <form className="flex flex-col gap-3 sm:flex-row" onSubmit={send}>
        <textarea className="min-w-0 flex-1 rounded border bg-transparent p-3" aria-label="Your message" maxLength={2000}
          value={text} onChange={(e) => { setText(e.target.value); stop(); }} required />
        <button className="rounded bg-teal-800 px-5 py-3 text-white disabled:opacity-50" disabled={busy || !consent}>
          {busy ? 'Listening…' : 'Send'}
        </button>
      </form>
      <div className="flex flex-wrap gap-4 underline">
        <button disabled={!last.current || !consent}
          onClick={() => { unlock(); if (last.current) void speak(last.current.text, last.current.audio); }}>Play reply</button>
        <button onClick={stop}>Stop speech</button>
        <button disabled={busy} onClick={() => { stop(); last.current = null; setMessages([]); setError(''); }}>Clear conversation</button>
      </div>
      {error && <p role="alert" className="text-red-700 dark:text-red-400">{error}</p>}
    </section>
  );
}
