import { supabase, encryptText, decryptText } from '../lib/supabase'

const CRYPTO_SECRET = import.meta.env.VITE_CRYPTO_SECRET || ''
const PROXY_BASE = (import.meta.env.VITE_SUPABASE_URL || '/api/proxy').replace(/\/+$/, '')

let lastSyncedRefreshToken = null

function getSsoEndpoint() {
  if (typeof window === 'undefined') return ''
  if (PROXY_BASE.startsWith('/')) {
    return `${window.location.origin}${PROXY_BASE}/__sso`
  }
  return `${PROXY_BASE}/__sso`
}

function readStoredSessionTokens() {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem('ozo-auth-token')
    if (!raw) return null
    const parsed = JSON.parse(raw)
    const session = parsed?.currentSession || parsed?.session || parsed
    if (session?.access_token && session?.refresh_token) {
      return {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      }
    }
  } catch (_) {}
  return null
}

/**
 * Syncs the current Supabase session tokens to the shared cross-domain SSO cookie
 * via the proxy worker so opening the sibling domain automatically restores login.
 */
export async function pushSharedSsoSession(session) {
  if (typeof window === 'undefined' || !session?.access_token || !session?.refresh_token) return
  if (lastSyncedRefreshToken === session.refresh_token) return

  const endpoint = getSsoEndpoint()
  if (!endpoint) return

  try {
    lastSyncedRefreshToken = session.refresh_token
    await fetch(endpoint, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      }),
    })
  } catch (_) {
    lastSyncedRefreshToken = null
  }
}

/**
 * Fetches the shared cross-domain SSO session if the current domain has no local session.
 */
export async function pullSharedSsoSession() {
  if (typeof window === 'undefined') return null
  const endpoint = getSsoEndpoint()
  if (!endpoint) return null

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2500)
  try {
    const res = await fetch(endpoint, {
      method: 'GET',
      credentials: 'include',
      signal: controller.signal,
    })
    if (!res.ok) return null
    const data = await res.json()
    if (data?.session?.access_token && data?.session?.refresh_token) {
      lastSyncedRefreshToken = data.session.refresh_token
      return data.session
    }
  } catch (_) {
    // Ignore when 3rd-party cookies or network fail; hash handoff / Google login still works
  } finally {
    clearTimeout(timer)
  }
  return null
}

/**
 * Clears the shared cross-domain SSO cookie when the user explicitly signs out.
 */
export async function clearSharedSsoSession() {
  lastSyncedRefreshToken = null
  if (typeof window === 'undefined') return
  const endpoint = getSsoEndpoint()
  if (!endpoint) return

  try {
    await fetch(endpoint, {
      method: 'DELETE',
      credentials: 'include',
    })
  } catch (_) {}
}

/**
 * Reads and immediately strips the encrypted #ozo_sso=... token payload from the URL fragment.
 */
export async function consumeUrlSsoHash() {
  if (typeof window === 'undefined') return null
  const hash = window.location.hash || ''
  if (!hash.includes('ozo_sso=')) return null

  const rawHash = hash.startsWith('#') ? hash.slice(1) : hash
  const params = new URLSearchParams(rawHash)
  const tokenHex = params.get('ozo_sso')
  if (!tokenHex) return null

  // Immediately strip the sensitive fragment from browser history & address bar
  params.delete('ozo_sso')
  const remainingHash = params.toString()
  const cleanUrl = `${window.location.pathname}${window.location.search}${remainingHash ? `#${remainingHash}` : ''}`
  try {
    window.history.replaceState(null, '', cleanUrl)
  } catch (_) {}

  if (!CRYPTO_SECRET) return null

  try {
    const decrypted = await decryptText(tokenHex, CRYPTO_SECRET)
    const payload = JSON.parse(decrypted)
    if (
      payload?.at &&
      payload?.rt &&
      typeof payload.exp === 'number' &&
      payload.exp > Date.now()
    ) {
      return {
        access_token: payload.at,
        refresh_token: payload.rt,
      }
    }
  } catch (err) {
    console.warn('[OZO SSO] Invalid or expired cross-domain token:', err)
  }
  return null
}

/**
 * Navigates to the sibling OZO domain (ozomart.store <-> ozosarthi.online) while carrying
 * an encrypted short-lived session handoff inside the URL fragment (#ozo_sso=...).
 */
export async function navigateCrossDomainWithSession(targetUrl, { replace = false } = {}) {
  if (typeof window === 'undefined') return

  let finalUrl = targetUrl
  try {
    let tokens = null
    try {
      const res = await Promise.race([
        supabase.auth.getSession(),
        new Promise((resolve) => setTimeout(() => resolve(null), 400)),
      ])
      const s = res?.data?.session
      if (s?.access_token && s?.refresh_token) {
        tokens = { access_token: s.access_token, refresh_token: s.refresh_token }
      }
    } catch (_) {}

    if (!tokens) {
      tokens = readStoredSessionTokens()
    }

    if (tokens && CRYPTO_SECRET) {
      const payload = JSON.stringify({
        at: tokens.access_token,
        rt: tokens.refresh_token,
        exp: Date.now() + 120_000,
      })
      const encrypted = await encryptText(payload, CRYPTO_SECRET)
      const urlObj = new URL(targetUrl, window.location.origin)
      urlObj.hash = `ozo_sso=${encrypted}`
      finalUrl = urlObj.toString()
    }
  } catch (_) {}

  if (replace) {
    window.location.replace(finalUrl)
  } else {
    window.location.href = finalUrl
  }
}
