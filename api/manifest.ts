import type { VercelRequest, VercelResponse } from '@vercel/node';
import { isSarthiRequest } from './_brand.js';

export default function handler(req: VercelRequest, res: VercelResponse) {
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
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600');
  return res.status(200).json(manifest);
}
