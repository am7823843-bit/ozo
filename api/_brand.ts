import type { VercelRequest, VercelResponse } from '@vercel/node';

export const MART_ORIGIN = 'https://www.ozomart.store';
export const SARTHI_ORIGIN = 'https://ozosarthi.online';
export const SARTHI_EMAIL = 'support@ozosarthi.online';
export const MART_EMAIL = 'contact@ozomart.store';

export const ALLOWED_ORIGINS = [
  'https://www.ozomart.store',
  'https://ozomart.store',
  'https://ozosarthi.online',
  'https://www.ozosarthi.online',
];

/**
 * Extracts normalized hostname (without port) from a Vercel request.
 */
export function getRequestHost(req: VercelRequest): string {
  const raw = String(
    req.headers['x-forwarded-host'] || req.headers.host || ''
  );
  const first = raw.split(',')[0].trim().toLowerCase();
  return first.split(':')[0];
}

/**
 * Detects whether the incoming request targets the OzoSarthi domain (ozosarthi.online)
 * or explicitly passes ?brand=sarthi for local diagnostics.
 */
export function isSarthiRequest(req: VercelRequest): boolean {
  const host = getRequestHost(req);
  if (
    host === 'ozosarthi.online' ||
    host === 'www.ozosarthi.online' ||
    host.endsWith('.ozosarthi.online') ||
    host.startsWith('ozosarthi.')
  ) {
    return true;
  }
  const brandQuery = String(req.query?.brand || '').toLowerCase();
  if (brandQuery === 'sarthi' || brandQuery === 'ozosarthi') {
    return true;
  }
  return false;
}

/**
 * Returns the canonical public origin (without trailing slash) for the request's domain.
 */
export function getDomainForReq(req: VercelRequest): string {
  return isSarthiRequest(req) ? SARTHI_ORIGIN : MART_ORIGIN;
}

/**
 * Resolves an allowed CORS origin for both OZO Mart and OzoSarthi domains + localhost.
 */
export function resolveAllowedCorsOrigin(req: VercelRequest): string {
  const origin = String(req.headers.origin || '');
  const isAllowed =
    ALLOWED_ORIGINS.includes(origin) ||
    /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);

  if (isAllowed && origin) return origin;
  return isSarthiRequest(req) ? SARTHI_ORIGIN : MART_ORIGIN;
}

/**
 * Applies standard CORS allow-origin header for API routes.
 */
export function applyCorsHeaders(
  req: VercelRequest,
  res: VercelResponse,
  methods = 'GET, POST, OPTIONS',
  headers = 'Content-Type, Authorization'
): void {
  res.setHeader('Access-Control-Allow-Origin', resolveAllowedCorsOrigin(req));
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', headers);
}
