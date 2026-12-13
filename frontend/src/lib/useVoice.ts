"use client";
import { useCallback, useEffect, useRef, useState } from 'react';

export type VoiceSource = 'elevenlabs' | 'browser' | null;

/**
 * Plays a reply and exposes its loudness for lip animation. Uses the ElevenLabs MP3 when there is
 * one; otherwise the browser's speech synthesis, whose audio cannot be measured, so the mouth
 * follows a synthetic envelope for as long as it speaks.
 */
export function useVoice() {
  const level = useRef(0);
  const context = useRef<AudioContext | null>(null);
  const node = useRef<AudioBufferSourceNode | null>(null);
  const frame = useRef(0);
  const run = useRef(0);
  const [speaking, setSpeaking] = useState(false);
  const [voice, setVoice] = useState<VoiceSource>(null);

  const stop = useCallback(() => {
    run.current += 1;
    try { node.current?.stop(); } catch { /* already stopped */ }
    node.current = null;
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
    cancelAnimationFrame(frame.current);
    level.current = 0;
    setSpeaking(false);
  }, []);

  // Must be called from a click or key press so that later playback is allowed (mobile browsers).
  const unlock = useCallback(() => {
    if (!context.current && typeof AudioContext !== 'undefined') context.current = new AudioContext();
    void context.current?.resume();
    if (window.speechSynthesis && !window.speechSynthesis.speaking) {
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(''));
    }
  }, []);

  const speakWithBrowser = useCallback((text: string, id: number) => {
    const synth = window.speechSynthesis;
    if (!synth) return false;
    const voices = synth.getVoices();
    const preferred = voices.find((v) => v.lang === 'en-IN' && /female|neerja|veena|heera/i.test(v.name))
      ?? voices.find((v) => v.lang === 'en-IN')
      ?? voices.find((v) => v.lang.startsWith('en') && /female|samantha|zira|karen/i.test(v.name));
    // Long utterances are cut off by some browsers, so queue one per sentence.
    const sentences = text.match(/[^.!?]+[.!?]*/g) ?? [text];
    sentences.forEach((sentence, index) => {
      const utterance = new SpeechSynthesisUtterance(sentence.trim());
      if (preferred) utterance.voice = preferred;
      utterance.lang = preferred?.lang ?? 'en-IN';
      utterance.onstart = () => {
        if (run.current !== id) return;
        setSpeaking(true);
        setVoice('browser');
        cancelAnimationFrame(frame.current);
        const animate = (time: number) => {
          if (run.current !== id) return;
          level.current = 0.15 + 0.5 * Math.abs(Math.sin(time / 95) * Math.sin(time / 260));
          frame.current = requestAnimationFrame(animate);
        };
        frame.current = requestAnimationFrame(animate);
      };
      const finish = () => {
        if (run.current === id && index === sentences.length - 1) stop();
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      synth.speak(utterance);
    });
    return true;
  }, [stop]);

  /** Returns false when neither voice is able to play. */
  const speak = useCallback(async (text: string, audio: string | null) => {
    stop();
    const id = run.current;
    const audioContext = context.current;
    if (audio && audioContext) {
      try {
        await audioContext.resume();
        const bytes = Uint8Array.from(atob(audio), (c) => c.charCodeAt(0));
        const buffer = await audioContext.decodeAudioData(bytes.buffer);
        if (run.current !== id) return true;
        if (audioContext.state !== 'running') return false;
        const source = audioContext.createBufferSource();
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        source.buffer = buffer;
        source.connect(analyser);
        analyser.connect(audioContext.destination);
        const samples = new Uint8Array(analyser.fftSize);
        const measure = () => {
          if (run.current !== id) return;
          analyser.getByteTimeDomainData(samples);
          const power = samples.reduce((sum, v) => sum + ((v - 128) / 128) ** 2, 0) / samples.length;
          level.current = Math.min(1, 4 * Math.sqrt(power));
          frame.current = requestAnimationFrame(measure);
        };
        source.onended = () => { if (run.current === id) stop(); };
        source.start();
        node.current = source;
        setSpeaking(true);
        setVoice('elevenlabs');
        measure();
        return true;
      } catch { /* fall through to the browser voice */ }
    }
    return speakWithBrowser(text, id);
  }, [speakWithBrowser, stop]);

  useEffect(() => () => { stop(); void context.current?.close(); context.current = null; }, [stop]);

  return { level, speaking, voice, speak, stop, unlock };
}
