import { VercelRequest, VercelResponse } from '@vercel/node';
import { getActiveCities } from './_supabase.js';
import { checkRateLimit, setRateLimitHeaders } from './_ratelimit.js';
import { isSarthiRequest, SARTHI_ORIGIN } from './_brand.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Apply Inbound Rate Limiting (e.g., 10 requests per minute)
  const rateLimitResult = await checkRateLimit(req, 10, 60);
  setRateLimitHeaders(res, rateLimitResult);
  if (!rateLimitResult.success) {
    return res.status(429).json({ error: 'Too Many Requests' });
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const { productSlug, productSlugs, cities, customUrls } = req.body || {};

  if (!productSlug && (!productSlugs || !Array.isArray(productSlugs)) && (!customUrls || !Array.isArray(customUrls))) {
    return res.status(400).json({ error: 'Bad Request: Missing productSlug, productSlugs, or customUrls array' });
  }

  const isSarthi = isSarthiRequest(req) || Boolean(req.body?.sarthi);
  const host = isSarthi ? 'ozosarthi.online' : (req.headers.host || 'www.ozomart.store');
  const protocol = host.includes('localhost') ? 'http' : 'https';

  const urls: string[] = [];

  if (Array.isArray(customUrls) && customUrls.length > 0) {
    const base = isSarthi ? SARTHI_ORIGIN : `${protocol}://${host}`;
    for (const u of customUrls) {
      if (typeof u === 'string' && u.trim()) {
        urls.push(u.startsWith('http') ? u.trim() : `${base}${u.startsWith('/') ? '' : '/'}${u.trim()}`);
      }
    }
  } else {
    // Fetch active cities from DB or fallback
    const activeCities = await getActiveCities();
    const activeCitySlugs = activeCities.map(c => c.slug);

    // Fallback to all serviceable cities if no specific cities were requested
    const citiesToIndex = Array.isArray(cities) && cities.length > 0
      ? cities.filter(c => activeCitySlugs.includes(c))
      : activeCitySlugs;

    // Build URLs based on input type
    if (productSlugs && Array.isArray(productSlugs)) {
      for (const slug of productSlugs) {
        for (const city of citiesToIndex) {
          if (slug === 'all' || slug === 'homepage') {
            urls.push(`${protocol}://${host}/${city}`);
          } else {
            urls.push(`${protocol}://${host}/${city}/${slug}`);
          }
        }
      }
    } else if (productSlug) {
      for (const city of citiesToIndex) {
        if (productSlug === 'all' || productSlug === 'homepage') {
          urls.push(`${protocol}://${host}/${city}`);
        } else {
          urls.push(`${protocol}://${host}/${city}/${productSlug}`);
        }
      }
    }
  }

  const indexNowKey = process.env.VITE_INDEXNOW_KEY || 'e8f38ed1f5024872aef3741996d6c9ba';

  try {
    // IndexNow allows maximum 10,000 URLs per request.
    // We chunk into batches of 5,000 URLs to be completely safe and avoid payloads that are too large.
    const CHUNK_SIZE = 5000;
    const urlChunks: string[][] = [];
    for (let i = 0; i < urls.length; i += CHUNK_SIZE) {
      urlChunks.push(urls.slice(i, i + CHUNK_SIZE));
    }

    // Skip external IndexNow ping on local dev/test environments (prevents connection stall)
    if (host.includes('localhost') || host.includes('127.0.0.1')) {
      return res.status(200).json({ success: true, message: 'Skipped IndexNow on local dev', indexedUrls: urls });
    }

    if (indexNowKey && urls.length > 0) {
      for (const chunk of urlChunks) {
        // Submit to IndexNow (Bing, Yandex, etc.) with 3-second hard timeout
        const abortCtrl = new AbortController();
        const timeoutId = setTimeout(() => abortCtrl.abort(), 3000);
        try {
          const indexNowRes = await fetch('https://api.indexnow.org/indexnow', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: abortCtrl.signal,
            body: JSON.stringify({
              host: host,
              key: indexNowKey,
              keyLocation: `${protocol}://${host}/${indexNowKey}.txt`,
              urlList: chunk
            })
          });
          
          if (!indexNowRes.ok) {
            const errorMsg = await indexNowRes.text();
            console.warn(`IndexNow submission failed (status ${indexNowRes.status}): ${errorMsg}`);
          }
        } catch (fetchErr: any) {
          console.warn('IndexNow request timed out or failed:', fetchErr?.message);
        } finally {
          clearTimeout(timeoutId);
        }
      }
    }

    return res.status(200).json({ success: true, indexedUrls: urls });
  } catch (error) {
    console.error('Instant Indexing error:', error);
    return res.status(500).json({ error: 'Internal Server Error during indexing' });
  }
}
