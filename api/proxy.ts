import { VercelRequest, VercelResponse } from '@vercel/node';
import { checkRateLimit, setRateLimitHeaders } from './_ratelimit.js';
import { IncomingMessage } from 'http';
import { ALLOWED_ORIGINS, resolveAllowedCorsOrigin } from './_brand.js';

// =============================================
// IMPORTANT: Disable Vercel's automatic body parser.
// The client sends encrypted hex strings with Content-Type: application/json.
// Vercel's parser would try to JSON.parse() the hex string and crash with 502.
// We read the raw body manually, exactly like Cloudflare Worker's request.text().
// =============================================
export const config = {
  api: {
    bodyParser: false,
  },
};

const CRYPTO_SECRET = process.env.VITE_CRYPTO_SECRET || "";
if (!CRYPTO_SECRET) {
  console.warn("VITE_CRYPTO_SECRET is missing. Secure proxy decryption will fail.");
}

// Read raw body as Buffer from the request stream so binary uploads stay intact
function getRawBuffer(req: IncomingMessage & { body?: any }): Promise<Buffer> {
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) {
      return Promise.resolve(req.body);
    }
    if (typeof req.body === 'string') {
      return Promise.resolve(Buffer.from(req.body, 'utf-8'));
    }
    try {
      return Promise.resolve(Buffer.from(JSON.stringify(req.body), 'utf-8'));
    } catch {
      return Promise.resolve(Buffer.alloc(0));
    }
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// Read raw body from the request stream (replaces Cloudflare's `await request.text()`)
async function getRawBody(req: IncomingMessage & { body?: any }): Promise<string> {
  const buf = await getRawBuffer(req);
  return buf.toString('utf-8');
}

// Helper functions for AES-GCM encryption/decryption
function bufToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBuf(hex: string): ArrayBuffer {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16);
  }
  return bytes.buffer;
}

async function encryptText(text: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const hash = await crypto.subtle.digest("SHA-256", keyData);
  const key = await crypto.subtle.importKey(
    "raw",
    hash,
    { name: "AES-GCM" },
    false,
    ["encrypt"]
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv },
    key,
    encoder.encode(text)
  );
  const combined = new Uint8Array(iv.length + ciphertext.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(ciphertext), iv.length);
  return bufToHex(combined.buffer);
}

async function decryptText(hex: string, secret: string): Promise<string> {
  const buf = hexToBuf(hex);
  const bytes = new Uint8Array(buf);
  const iv = bytes.slice(0, 12);
  const ciphertext = bytes.slice(12);
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);
  const hash = await crypto.subtle.digest("SHA-256", keyData);
  const key = await crypto.subtle.importKey(
    "raw",
    hash,
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: iv },
    key,
    ciphertext
  );
  return new TextDecoder().decode(decrypted);
}

function parseCookieValue(cookieHeader: string, name: string): string {
  if (!cookieHeader) return '';
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return '';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const url = new URL(req.url || '', 'http://localhost');
  url.searchParams.delete('path');
  const cleanPath = url.pathname.replace(/^\/api\/proxy/, '');

  if (cleanPath === '/__sso') {
    const origin = String(req.headers.origin || '');
    const isAllowed =
      ALLOWED_ORIGINS.includes(origin) ||
      /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);

    if (!isAllowed || !origin) {
      return res.status(403).json({ error: 'Origin not allowed' });
    }

    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }

    const reqProto = String(req.headers['x-forwarded-proto'] || 'https');
    const isHttps = reqProto === 'https';
    const cookieAttrs = `HttpOnly; Path=/; SameSite=None${isHttps ? '; Secure' : ''}`;

    if (req.method === 'DELETE') {
      res.setHeader('Set-Cookie', `ozo_sso=; ${cookieAttrs}; Max-Age=0`);
      return res.status(200).json({ ok: true });
    }

    if (!CRYPTO_SECRET) {
      return res.status(200).json({ session: null });
    }

    if (req.method === 'POST') {
      try {
        const raw = await getRawBody(req);
        const body = JSON.parse(raw || '{}');
        if (!body?.access_token || !body?.refresh_token) {
          return res.status(400).json({ error: 'Missing session tokens' });
        }
        const encrypted = await encryptText(
          JSON.stringify({ at: body.access_token, rt: body.refresh_token, ts: Date.now() }),
          CRYPTO_SECRET
        );
        res.setHeader('Set-Cookie', `ozo_sso=${encrypted}; ${cookieAttrs}; Max-Age=2592000`);
        return res.status(200).json({ ok: true });
      } catch {
        return res.status(400).json({ error: 'Invalid SSO payload' });
      }
    }

    if (req.method === 'GET') {
      try {
        const rawCookie = parseCookieValue(String(req.headers.cookie || ''), 'ozo_sso');
        if (rawCookie) {
          const parsed = JSON.parse(await decryptText(rawCookie, CRYPTO_SECRET));
          if (parsed?.at && parsed?.rt) {
            return res.status(200).json({
              session: { access_token: parsed.at, refresh_token: parsed.rt },
            });
          }
        }
      } catch {}
      return res.status(200).json({ session: null });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  }

  const corsHeaders = {
    "Access-Control-Allow-Origin": resolveAllowedCorsOrigin(req),
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS, PATCH",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Expose-Headers": "x-encrypted",
    "Vary": "Origin",
  };

  // Set CORS headers
  Object.entries(corsHeaders).forEach(([key, value]) => {
    res.setHeader(key, value);
  });

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  // Apply rate limit on proxy endpoints (e.g. max 150 requests per minute)
  const rateLimitResult = await checkRateLimit(req, 150, 60);
  setRateLimitHeaders(res, rateLimitResult);
  if (!rateLimitResult.success) {
    const clientIp = req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'unknown';
    console.warn(`[Proxy Rate Limit Exceeded] IP: ${clientIp}`);
    return res.status(429).json({ error: "Too many requests. Rate limit exceeded." });
  }

  const SUPABASE_URL = process.env.VITE_SUPABASE_DIRECT_URL || "https://ungxccwdondssatixzlz.supabase.co";
  const VAULT_SUPABASE_URL = process.env.VITE_CARE_VAULT_SUPABASE_URL || "https://kxcfxuzphhppeifelizw.supabase.co";

  try {

    if (!cleanPath || cleanPath === "/" || cleanPath === "/favicon.ico") {
      return res.status(200).send("OZO Proxy Active ✅");
    }

    if (req.headers.upgrade === "websocket") {
      return res.status(400).send("WebSocket not supported. Use direct Supabase URL for realtime.");
    }

    const isVaultProxy = cleanPath === '/__vault' || cleanPath.startsWith('/__vault/');
    const upstreamPath = isVaultProxy ? (cleanPath.replace(/^\/__vault/, '') || '/') : cleanPath;
    const targetUrl = `${isVaultProxy ? VAULT_SUPABASE_URL : SUPABASE_URL}${upstreamPath}${url.search}`;
    
    // Construct proxy headers to forward to Supabase
    const proxyHeaders = new Headers();
    const headersToForward = [
      'authorization',
      'apikey',
      'content-type',
      'prefer',
      'x-client-info',
      'accept',
      'x-original-content-type',
      'user-agent',
      'x-forwarded-for',
      'x-admin-token',
      'x-main-authorization',
      'x-upsert'
    ];

    headersToForward.forEach(header => {
      const value = req.headers[header];
      if (value) {
        // Authorization and apikey MUST be single values — if the client sends
        // duplicate header variants (e.g. 'Authorization' and 'authorization'),
        // Node.js concatenates them into an array. Joining with ', ' produces a
        // malformed JWT like "Bearer eyJ..., Bearer eyJ..." which PostgREST
        // rejects with "Expected 3 parts in JWT; got 5".
        if (header === 'authorization' || header === 'apikey') {
          const single = Array.isArray(value) ? value[value.length - 1] : value;
          proxyHeaders.set(header, single);
        } else {
          proxyHeaders.set(header, Array.isArray(value) ? value.join(', ') : value);
        }
      }
    });

    // Explicit fallback for client IP forwarding to prevent GoTrue token recycling triggers
    if (!proxyHeaders.has('x-forwarded-for')) {
      const ip = req.headers['x-forwarded-for'] || req.socket?.remoteAddress;
      if (ip) {
        proxyHeaders.set('x-forwarded-for', Array.isArray(ip) ? ip.join(', ') : ip);
      }
    }

    const isHead = req.method === "HEAD";
    const fetchOptions: RequestInit = {
      method: isHead ? "GET" : req.method,
      headers: proxyHeaders,
      redirect: "manual",
    };

    // Read raw body safely (preserve binary buffers for multipart/audio/image uploads & vault proxy)
    if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method || '')) {
      const incomingCt = String(req.headers['content-type'] || '').toLowerCase();
      const isBinaryOrMultipart =
        isVaultProxy ||
        incomingCt.includes('multipart/form-data') ||
        incomingCt.includes('application/octet-stream') ||
        incomingCt.startsWith('image/') ||
        incomingCt.startsWith('audio/') ||
        incomingCt.startsWith('application/pdf');

      const isRequestEncrypted = !isBinaryOrMultipart && req.headers["x-encrypted"] === "true";

      if (isBinaryOrMultipart && !isRequestEncrypted) {
        fetchOptions.body = new Uint8Array(await getRawBuffer(req));
      } else {
        let reqBody = await getRawBody(req);
        if (isRequestEncrypted && reqBody) {
          if (!CRYPTO_SECRET) {
            console.error("Cannot decrypt: VITE_CRYPTO_SECRET is empty on server.");
            return res.status(500).json({ error: "Server encryption key not configured." });
          }
          try {
            reqBody = await decryptText(reqBody, CRYPTO_SECRET);
          } catch (err) {
            console.error("Failed to decrypt request body:", err);
            return res.status(400).json({ error: "Request decryption failed." });
          }
        }
        fetchOptions.body = reqBody;

        if (isRequestEncrypted) {
          const origCt = req.headers['x-original-content-type'];
          if (origCt) {
            proxyHeaders.set('content-type', Array.isArray(origCt) ? origCt.join(', ') : origCt);
          } else {
            proxyHeaders.set('content-type', 'application/json');
          }
          proxyHeaders.delete('x-original-content-type');
        }
      }
    }

    // Abort outbound fetch if Supabase doesn't respond within 15 seconds
    // to prevent the Vercel function from hanging until its own hard timeout.
    const controller = new AbortController();
    const fetchTimeout = setTimeout(() => controller.abort(), 15000);
    fetchOptions.signal = controller.signal;

    let response: Response;
    try {
      response = await fetch(targetUrl, fetchOptions);
    } catch (fetchErr: any) {
      clearTimeout(fetchTimeout);
      if (fetchErr.name === 'AbortError') {
        console.error("Proxy fetch timed out for:", targetUrl);
        return res.status(504).json({ error: "Upstream request timed out." });
      }
      throw fetchErr; // re-throw to outer catch for 502
    }
    clearTimeout(fetchTimeout);

    // Prepare response headers
    const responseHeaders = new Headers(response.headers);
    responseHeaders.delete('content-encoding');
    responseHeaders.delete('content-length');

    // Handle redirection locations if any
    if (response.status >= 300 && response.status < 400) {
      let location = responseHeaders.get("Location");
      if (location) {
        const supabaseHost = new URL(SUPABASE_URL).host;
        const reqHost = req.headers.host || '';
        // Only rewrite the origin (protocol+host) of the Location URL itself.
        // Do NOT blindly string-replace all occurrences of the supabase host,
        // because that also replaces the host inside query parameters like
        // redirect_uri in OAuth authorize URLs. This breaks the OAuth flow:
        // Google would receive redirect_uri=ozomart.store/auth/v1/callback
        // instead of the real Supabase callback URL, causing the auth code to
        // come back to the client app instead of Supabase's server.
        try {
          const locUrl = new URL(location);
          if (locUrl.host === supabaseHost) {
            // Determine scheme: use https if the incoming request looks like https
            const reqProto = (req.headers['x-forwarded-proto'] || 'https') as string;
            locUrl.protocol = reqProto + ':';
            locUrl.host = reqHost;
            location = locUrl.toString();
          }
        } catch {
          // If location is a relative URL or unparseable, fall back to the
          // old approach but ONLY replace the very start of the URL to
          // avoid mangling query strings.
          if (location.startsWith(`https://${supabaseHost}`)) {
            const reqProto = (req.headers['x-forwarded-proto'] || 'https') as string;
            location = location.replace(`https://${supabaseHost}`, `${reqProto}://${reqHost}`);
          } else if (location.startsWith(`http://${supabaseHost}`)) {
            const reqProto = (req.headers['x-forwarded-proto'] || 'https') as string;
            location = location.replace(`http://${supabaseHost}`, `${reqProto}://${reqHost}`);
          }
        }
        responseHeaders.set("Location", location);
      }
    }

    // Set all response headers to response object
    responseHeaders.forEach((value, key) => {
      res.setHeader(key, value);
    });
    
    // Ensure CORS headers override any backend responses
    Object.entries(corsHeaders).forEach(([key, value]) => {
      res.setHeader(key, value);
    });

    // Encrypt response payload if it is JSON (skip for __vault direct responses)
    if (!isHead) {
      const contentType = responseHeaders.get("content-type") || "";
      if (contentType.includes("application/json")) {
        try {
          const rawText = await response.text();
          if (isVaultProxy || !CRYPTO_SECRET) {
            return res.status(response.status).send(rawText);
          }
          try {
            const encryptedHex = await encryptText(rawText, CRYPTO_SECRET);
            res.setHeader("content-type", "text/plain");
            res.setHeader("x-encrypted", "true");
            return res.status(response.status).send(encryptedHex);
          } catch {
            return res.status(response.status).send(rawText);
          }
        } catch {
          return res.status(response.status).send('{"error":"Failed to read response body"}');
        }
      } else {
        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        return res.status(response.status).send(buffer);
      }
    }

    return res.status(response.status).end();

  } catch (error: any) {
    console.error("Proxy Error:", error);
    return res.status(502).json({ error: error.message });
  }
}
