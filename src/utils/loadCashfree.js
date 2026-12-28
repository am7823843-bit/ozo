/**
 * Dynamic loader & preconnector for Cashfree Payment Gateway SDK (v3).
 * Loads the external SDK only when the payment flow is triggered,
 * preventing render-blocking and saving ~100KB+ on initial page loads.
 *
 * NOTE: Never set `crossOrigin = 'anonymous'` on the Cashfree <script> tag —
 * sdk.cashfree.com does not send Access-Control-Allow-Origin headers, so setting
 * crossOrigin causes browsers to block the script under CORS policy.
 */
let cashfreeLoadPromise = null
let cashfreePreconnected = false

const CASHFREE_SDK_URL = 'https://sdk.cashfree.com/js/v3/cashfree.js'
const SDK_LOAD_TIMEOUT_MS = 12000

export const preconnectCashfree = () => {
  if (typeof document === 'undefined' || cashfreePreconnected) return
  cashfreePreconnected = true

  const origins = [
    'https://sdk.cashfree.com',
    'https://api.cashfree.com'
  ]

  origins.forEach((href) => {
    if (document.querySelector(`link[rel="preconnect"][href="${href}"]`)) return
    const link = document.createElement('link')
    link.rel = 'preconnect'
    link.href = href
    document.head.appendChild(link)
  })
}

export const loadCashfreeSdk = () => {
  if (typeof window === 'undefined') return Promise.resolve(null)
  if (window.Cashfree) return Promise.resolve(window.Cashfree)
  if (cashfreeLoadPromise) return cashfreeLoadPromise

  preconnectCashfree()

  cashfreeLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src*="cashfree.com"]')
    if (existing) {
      // Remove stale/failed or previously errored script tags so retries never hang
      if (existing.dataset.cfStatus === 'error' || existing.dataset.cfStatus !== 'loading') {
        existing.remove()
      } else {
        const timeoutId = setTimeout(() => {
          cashfreeLoadPromise = null
          existing.dataset.cfStatus = 'error'
          existing.remove()
          reject(new Error('Cashfree SDK load timed out. Please try again.'))
        }, SDK_LOAD_TIMEOUT_MS)

        existing.addEventListener('load', () => {
          clearTimeout(timeoutId)
          if (window.Cashfree) {
            resolve(window.Cashfree)
          } else {
            cashfreeLoadPromise = null
            existing.remove()
            reject(new Error('Cashfree SDK loaded without Cashfree global'))
          }
        }, { once: true })

        existing.addEventListener('error', () => {
          clearTimeout(timeoutId)
          cashfreeLoadPromise = null
          existing.dataset.cfStatus = 'error'
          existing.remove()
          reject(new Error('Failed to load Cashfree SDK from CDN'))
        }, { once: true })
        return
      }
    }

    const script = document.createElement('script')
    script.src = CASHFREE_SDK_URL
    script.async = true
    script.dataset.cfStatus = 'loading'

    const timeoutId = setTimeout(() => {
      cashfreeLoadPromise = null
      script.dataset.cfStatus = 'error'
      script.remove()
      reject(new Error('Cashfree SDK load timed out. Please check your connection and try again.'))
    }, SDK_LOAD_TIMEOUT_MS)

    script.onload = () => {
      clearTimeout(timeoutId)
      if (window.Cashfree) {
        script.dataset.cfStatus = 'loaded'
        resolve(window.Cashfree)
      } else {
        cashfreeLoadPromise = null
        script.dataset.cfStatus = 'error'
        script.remove()
        reject(new Error('Cashfree SDK initialized unsuccessfully'))
      }
    }

    script.onerror = () => {
      clearTimeout(timeoutId)
      cashfreeLoadPromise = null
      script.dataset.cfStatus = 'error'
      script.remove()
      reject(new Error('Failed to load Cashfree SDK from CDN'))
    }

    document.head.appendChild(script)
  })

  return cashfreeLoadPromise
}

export default loadCashfreeSdk
