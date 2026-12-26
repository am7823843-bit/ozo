import type { VercelRequest, VercelResponse } from '@vercel/node';
import { isSarthiRequest, SARTHI_ORIGIN, MART_ORIGIN } from './_brand.js';

export default function handler(req: VercelRequest, res: VercelResponse) {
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
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600');
  return res.status(200).send(content);
}
