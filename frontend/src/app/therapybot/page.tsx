"use client";
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type FormEvent } from 'react';
const Avatar = dynamic(() => import('@/components/SupportAvatar'), {ssr:false});
type Message = {role: 'user' | 'assistant'; text: string};
export default function Companion() {
  const [messages, setMessages] = useState<Message[]>([]), [text, setText] = useState('');
  const [consent, setConsent] = useState(false), [busy, setBusy] = useState(false);
  const [error, setError] = useState(''), [expression, setExpression] = useState('calm');
  const [audioReady, setAudioReady] = useState(false);
  const level = useRef(0), audio = useRef<HTMLAudioElement | null>(null);
  const context = useRef<AudioContext | null>(null), analyser = useRef<AnalyserNode | null>(null);
  const source = useRef<MediaElementAudioSourceNode | null>(null), frame = useRef(0);
  useEffect(() => () => {audio.current?.pause(); cancelAnimationFrame(frame.current); void context.current?.close();}, []);
  function stop() { audio.current?.pause(); cancelAnimationFrame(frame.current); level.current = 0; }
  function meter() {
    if (!analyser.current || !audio.current || audio.current.paused) {level.current = 0; return;}
    const samples = new Uint8Array(analyser.current.fftSize); analyser.current.getByteTimeDomainData(samples);
    level.current = Math.min(1, 4 * Math.sqrt(samples.reduce((sum,v) => sum + ((v-128)/128)**2, 0) / samples.length));
    frame.current = requestAnimationFrame(meter);
  }
  async function play() {
    try {await context.current?.resume(); await audio.current?.play(); cancelAnimationFrame(frame.current); meter();}
    catch {setError('Select Play reply to allow audio playback.');}
  }
  async function send(event: FormEvent) {
    event.preventDefault(); if (busy || !consent || !text.trim()) return;
    stop(); setAudioReady(false); setError(''); setBusy(true);
    const message = text.trim(); setText('');
    try {
      // Create/resume the audio context during the user's gesture.
      if (!context.current) context.current = new AudioContext();
      await context.current.resume();
      const history = messages.slice(-12);
      setMessages(previous => [...previous, {role:'user', text:message}]);
      const response = await fetch('/api/companion', {method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({message, history, consent}), signal:AbortSignal.timeout(70000)});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to respond.');
      setMessages(previous => [...previous, {role:'assistant', text:data.reply}]); setExpression(data.expression);
      if (data.audio && audio.current) {
        audio.current.src = `data:audio/mpeg;base64,${data.audio}`;
        if (!source.current) {
          source.current = context.current.createMediaElementSource(audio.current);
          analyser.current = context.current.createAnalyser(); analyser.current.fftSize = 256;
          source.current.connect(analyser.current); analyser.current.connect(context.current.destination);
        }
        setAudioReady(true); await play();
      } else {setError('Voice is unavailable; the text reply is available above.');}
    } catch (err) {setError(err instanceof Error ? err.message : 'Unable to respond.');}
    finally {setBusy(false);}
  }
  return <section className="mx-auto max-w-3xl w-full p-6 space-y-4">
    <h1 className="text-3xl font-semibold">A space to talk</h1><p>An AI emotional-support companion, not a licensed therapist. If you are in immediate danger, seek local emergency help when safe.</p>
    <Avatar level={level} expression={expression}/>
    <label className="flex gap-2"><input type="checkbox" checked={consent} onChange={e => {setConsent(e.target.checked); if (!e.target.checked) stop();}} disabled={busy}/>I agree to send this conversation to the configured AI and voice providers. Please avoid identifying details.</label>
    <div role="log" aria-live="polite" className="space-y-3">{messages.map((m,i) => <p key={i} className="border rounded p-3 whitespace-pre-wrap"><strong>{m.role === 'user' ? 'You' : 'Companion'}: </strong>{m.text}</p>)}</div>
    <form className="flex gap-3" onSubmit={send}><textarea className="border rounded p-3 flex-1" aria-label="Your message" maxLength={2000} value={text} onChange={e => {setText(e.target.value); stop();}} required/>
      <button className="bg-teal-800 text-white rounded px-5 disabled:opacity-50" disabled={busy || !consent}>{busy ? 'Listening…' : 'Send'}</button></form>
    <div className="flex gap-4"><button onClick={play} disabled={!audioReady || !consent}>Play reply</button><button onClick={stop}>Stop speech</button>
    <button disabled={busy} onClick={() => {stop(); setMessages([]); setAudioReady(false); if (audio.current) audio.current.removeAttribute('src');}}>Clear conversation</button></div>
    {error && <p role="status">{error}</p>}<audio ref={audio} onEnded={() => {level.current=0;}} hidden/>
  </section>;
}
