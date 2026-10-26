import { proxySupport } from '@/lib/supportProxy';
export const runtime = 'nodejs';
export const maxDuration = 60;
export async function POST(req: Request) { return proxySupport(req, '/companion'); }
