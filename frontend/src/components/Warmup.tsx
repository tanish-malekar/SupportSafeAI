"use client";
import { useEffect } from 'react';

// The API sleeps when idle on the free tier; wake it while the visitor is still reading or typing.
export default function Warmup() {
  useEffect(() => { void fetch('/api/warmup', { cache: 'no-store' }).catch(() => {}); }, []);
  return null;
}
