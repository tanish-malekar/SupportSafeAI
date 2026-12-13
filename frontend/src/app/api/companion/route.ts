import { proxySupport } from '@/lib/supportProxy';
export const runtime = 'nodejs';
export const maxDuration = 90;
export async function POST(req: Request) { return proxySupport(req, '/companion'); }
