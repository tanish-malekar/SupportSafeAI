import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

let lastPing = 0;

export async function GET() {
  const origin = process.env.SUPPORT_API_URL;
  // One ping a minute per server instance is enough to keep the service awake.
  if (origin && Date.now() - lastPing > 60_000) {
    lastPing = Date.now();
    await fetch(`${origin.replace(/\/$/, '')}/health`, { cache: 'no-store', signal: AbortSignal.timeout(55000) })
      .catch(() => { lastPing = 0; });
  }
  return new NextResponse(null, { status: 204 });
}
