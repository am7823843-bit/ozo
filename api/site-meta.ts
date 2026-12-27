import type { VercelRequest, VercelResponse } from '@vercel/node';
import { isSarthiRequest, SARTHI_ORIGIN, MART_ORIGIN } from './_brand.js';

function setEdgeCacheHeaders(res: VercelResponse, maxAge = 86400) {
  res.setHeader('Cache-Control', `public, max-age=3600, s-maxage=${maxAge}, stale-while-revalidate=${maxAge}`);
  res.setHeader('CDN-Cache-Control', `public, max-age=${maxAge}, stale-while-revalidate=${maxAge}`);
  res.setHeader('Vercel-CDN-Cache-Control', `public, max-age=${maxAge}, stale-while-revalidate=${maxAge}`);
}

function handleRobots(req: VercelRequest, res: VercelResponse) {
  const isSarthi = isSarthiRequest(req);

  const content = isSarthi
    ? `User-agent: *
Allow: /

# Exclude Mart-only, Admin, Portals, and Private Patient Rooms from OzoSarthi crawling
Disallow: /products
Disallow: /product/
Disallow: /category/
Disallow: /categories
Disallow: /offers
Disallow: /admin/
Disallow: /mart/
Disallow: /captain/
Disallow: /checkout/
Disallow: /orders/
Disallow: /profile/
Disallow: /settings/
Disallow: /cart
Disallow: /doctor/
Disallow: /doctor-portal/
Disallow: /pharmacy/
Disallow: /pharmacy-portal/
Disallow: /care/room/
Disallow: /care/consultation/
Disallow: /care/my-appointments/
Disallow: /appointments/
Disallow: /book/
Disallow: /services/my-bookings
Disallow: /services/booking/

Sitemap: ${SARTHI_ORIGIN}/sitemap.xml`
    : `User-agent: *
Allow: /

# Exclude OzoSarthi/Services, Admin, Mart and Captain dashboard pathways from Mart crawling
Disallow: /care
Disallow: /care/
Disallow: /doctors
Disallow: /doctors/
Disallow: /services
Disallow: /services/
Disallow: /doctor/
Disallow: /pharmacy/
Disallow: /admin/
Disallow: /mart/
Disallow: /captain/
Disallow: /checkout/
Disallow: /orders/
Disallow: /profile/
Disallow: /settings/
Disallow: /cart

Sitemap: ${MART_ORIGIN}/sitemap.xml`;

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  setEdgeCacheHeaders(res, 86400);
  return res.status(200).send(content);
}

function handleManifest(req: VercelRequest, res: VercelResponse) {
  const isSarthi = isSarthiRequest(req);

  const manifest = isSarthi
    ? {
        name: 'OzoSarthi',
        short_name: 'OzoSarthi',
        description: 'NMC-verified doctors, instant OPD queue tokens & online teleconsultation on OzoSarthi',
        icons: [
          {
            src: '/favicon-32x32.png',
            sizes: '32x32',
            type: 'image/png',
          },
          {
            src: '/android-chrome-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/android-chrome-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
        theme_color: '#059669',
        background_color: '#0c1015',
        display: 'standalone',
        start_url: '/',
        scope: '/',
      }
    : {
        name: 'OZO Mart',
        short_name: 'OZO',
        description: '30-minute grocery delivery in Aurangabad, Bihar',
        icons: [
          {
            src: '/favicon-32x32.png',
            sizes: '32x32',
            type: 'image/png',
          },
          {
            src: '/android-chrome-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/android-chrome-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
        theme_color: '#E23744',
        background_color: '#E23744',
        display: 'standalone',
        start_url: '/',
        scope: '/',
      };

  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  setEdgeCacheHeaders(res, 86400);
  return res.status(200).json(manifest);
}

function handleIndexNow(req: VercelRequest, res: VercelResponse) {
  const { key } = req.query;
  const indexNowKey = process.env.VITE_INDEXNOW_KEY || 'e8f38ed1f5024872aef3741996d6c9ba';

  if (!indexNowKey || key !== indexNowKey) {
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
    return res.status(404).send('Not Found');
  }

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  setEdgeCacheHeaders(res, 86400);
  return res.status(200).send(indexNowKey);
}

/**
 * Consolidated lightweight metadata handler for /robots.txt, /manifest.json, and IndexNow key verification.
 * Kept free of Supabase/Redis clients so cold starts and Fluid Compute memory usage remain minimal.
 */
export default function handler(req: VercelRequest, res: VercelResponse) {
  const type = String(req.query.type || '').toLowerCase();

  if (type === 'robots') {
    return handleRobots(req, res);
  }
  if (type === 'manifest') {
    return handleManifest(req, res);
  }
  if (type === 'indexnow' || req.query.key !== undefined) {
    return handleIndexNow(req, res);
  }

  return res.status(400).send('Invalid site-meta type');
}
