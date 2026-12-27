/**
 * Central Brand & Dual-Domain Configuration
 * - OZO Mart: ozomart.store (Groceries & Mart ONLY)
 * - OzoSarthi: ozosarthi.online (OzoSarthi Healthcare + OZO Services)
 */

export const MART_ORIGIN = 'https://www.ozomart.store'
export const SARTHI_ORIGIN = 'https://ozosarthi.online'
export const SARTHI_EMAIL = 'support@ozosarthi.online'
export const MART_EMAIL = 'contact@ozomart.store'

export const isLocalHost = (customHostname = null) => {
  if (typeof window === 'undefined' && !customHostname) return false
  const hostname = String(customHostname || window.location.hostname || '').toLowerCase()
  return hostname === 'localhost' || hostname === '127.0.0.1'
}

/**
 * Returns true when the current hostname belongs to OzoSarthi (ozosarthi.online)
 * or when explicitly previewing Sarthi locally via ?brand=sarthi.
 */
export const isSarthiHost = (customHostname = null) => {
  if (typeof window === 'undefined' && !customHostname) return false
  const hostname = String(
    customHostname || window.location.hostname || ''
  ).toLowerCase()

  if (
    hostname === 'ozosarthi.online' ||
    hostname === 'www.ozosarthi.online' ||
    hostname.endsWith('.ozosarthi.online') ||
    hostname.startsWith('ozosarthi.')
  ) {
    return true
  }

  // Optional local testing flag: ?brand=sarthi
  if (typeof window !== 'undefined' && isLocalHost(hostname)) {
    try {
      const params = new URLSearchParams(window.location.search)
      if (params.get('brand') === 'sarthi') return true
    } catch {
      // ignore URL parsing errors
    }
  }

  return false
}

export const isMartHost = (customHostname = null) => {
  if (typeof window === 'undefined' && !customHostname) return false
  const hostname = String(customHostname || window.location.hostname || '').toLowerCase()
  return hostname === 'ozomart.store' || hostname === 'www.ozomart.store' || hostname.endsWith('.ozomart.store')
}

/**
 * Canonical home path for the OzoSarthi healthcare vertical.
 * On ozosarthi.online, root '/' IS OzoSarthi Home.
 * On localhost/preview, '/care' is OzoSarthi Home.
 */
export const getCareHomePath = () => (isSarthiHost() ? '/' : '/care')

/**
 * Returns external full URL when switching verticals across domains on production,
 * or null if the navigation should stay inside the current SPA router.
 */
export const getCrossDomainRedirectUrl = (mode, customPath = '') => {
  if (typeof window === 'undefined' || isLocalHost()) return null
  const onSarthi = isSarthiHost()
  const onMart = isMartHost()

  if (mode === 'mart' && onSarthi) {
    return `${MART_ORIGIN}${customPath || '/'}`
  }
  if ((mode === 'care' || mode === 'services') && onMart) {
    const defaultPath = mode === 'services' ? '/services' : '/'
    return `${SARTHI_ORIGIN}${customPath || defaultPath}`
  }
  return null
}

/**
 * Returns the canonical public origin for the active domain.
 */
export const getBrandOrigin = () => (isSarthiHost() ? SARTHI_ORIGIN : MART_ORIGIN)

/**
 * Returns active brand metadata based on hostname (or explicit vertical override).
 */
export const getBrandInfo = (forceSarthi = null) => {
  const sarthi = forceSarthi !== null ? Boolean(forceSarthi) : isSarthiHost()
  return sarthi
    ? {
        isSarthi: true,
        name: 'OzoSarthi',
        shortName: 'OzoSarthi',
        tagline: 'Verified Doctors, OPD Queue Tokens & Doorstep Services',
        origin: SARTHI_ORIGIN,
        email: SARTHI_EMAIL,
        themeColor: '#059669',
      }
    : {
        isSarthi: false,
        name: 'OZO Mart',
        shortName: 'OZO',
        tagline: '30-Min Grocery Delivery in Aurangabad & Bihar',
        origin: MART_ORIGIN,
        email: MART_EMAIL,
        themeColor: '#E23744',
      }
}
