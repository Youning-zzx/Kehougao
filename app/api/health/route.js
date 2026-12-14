import { store } from '../../../lib/local.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  try {
    if (!store().health()) throw Error('database unavailable');
    return Response.json({ status: 'ok', database: 'ok' }, {
      headers: { 'Cache-Control': 'no-store' }
    });
  } catch {
    return Response.json({ status: 'error', database: 'unavailable' }, {
      status: 503, headers: { 'Cache-Control': 'no-store' }
    });
  }
}
