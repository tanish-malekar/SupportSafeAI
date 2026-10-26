import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

export async function proxySupport(req: Request, path: '/legal' | '/companion') {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Sign in to use support.' }, { status: 401 });
  const origin = process.env.SUPPORT_API_URL;
  const token = process.env.SUPPORT_API_TOKEN;
  if (!origin || !token) return NextResponse.json({ error: 'Support service is not configured.' }, { status: 503 });
  try {
    const raw = await req.text();
    if (raw.length > 40000) return NextResponse.json({ error: 'Message is too long.' }, { status: 413 });
    const body = JSON.parse(raw);
    const response = await fetch(`${origin.replace(/\/$/, '')}${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body), signal: AbortSignal.timeout(65000), cache: 'no-store',
    });
    if (!response.ok) return NextResponse.json({ error: response.status === 422 ? 'Check your message, jurisdiction, and consent.' : 'Support service is temporarily unavailable.' }, { status: response.status === 422 ? 422 : 503 });
    return NextResponse.json(await response.json(), { headers: { 'Cache-Control': 'no-store' } });
  } catch { return NextResponse.json({ error: 'Support service is temporarily unavailable.' }, { status: 503 }); }
}
