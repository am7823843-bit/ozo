/**
 * Dynamic loader & preconnector for Razorpay Checkout SDK.
 * Shares a single in-flight promise so background preloading and click-time
 * invocation never inject duplicate script tags or block sequentially.
 */
let razorpayLoadPromise = null
let preconnected = false

const RAZORPAY_SDK_URL = 'https://checkout.razorpay.com/v1/checkout.js'
const SDK_LOAD_TIMEOUT_MS = 12000

export const preconnectRazorpay = () => {
  if (typeof document === 'undefined' || preconnected) return
  preconnected = true

  const origins = [
    'https://checkout.razorpay.com',
    'https://api.razorpay.com'
  ]

  origins.forEach((href) => {
    if (document.querySelector(`link[rel="preconnect"][href="${href}"]`)) return
    const link = document.createElement('link')
    link.rel = 'preconnect'
    link.href = href
    document.head.appendChild(link)
  })
}

export const loadRazorpaySdk = () => {
  if (typeof window === 'undefined') return Promise.resolve(null)
  if (window.Razorpay) return Promise.resolve(window.Razorpay)
  if (razorpayLoadPromise) return razorpayLoadPromise

  preconnectRazorpay()

  razorpayLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src*="checkout.razorpay.com"]')
    if (existing) {
      if (existing.dataset.rzpStatus === 'error' || existing.dataset.rzpStatus !== 'loading') {
        existing.remove()
      } else {
        const timeoutId = setTimeout(() => {
          razorpayLoadPromise = null
          existing.dataset.rzpStatus = 'error'
          existing.remove()
          reject(new Error('Razorpay SDK load timed out. Please try again.'))
        }, SDK_LOAD_TIMEOUT_MS)

        existing.addEventListener('load', () => {
          clearTimeout(timeoutId)
          if (window.Razorpay) {
            resolve(window.Razorpay)
          } else {
            razorpayLoadPromise = null
            existing.remove()
            reject(new Error('Razorpay SDK loaded without Razorpay global'))
          }
        }, { once: true })

        existing.addEventListener('error', () => {
          clearTimeout(timeoutId)
          razorpayLoadPromise = null
          existing.dataset.rzpStatus = 'error'
          existing.remove()
          reject(new Error('Failed to load Razorpay SDK'))
        }, { once: true })
        return
      }
    }

    const script = document.createElement('script')
    script.src = RAZORPAY_SDK_URL
    script.async = true
    script.dataset.rzpStatus = 'loading'

    const timeoutId = setTimeout(() => {
      razorpayLoadPromise = null
      script.dataset.rzpStatus = 'error'
      script.remove()
      reject(new Error('Razorpay SDK load timed out. Please check your connection and try again.'))
    }, SDK_LOAD_TIMEOUT_MS)

    script.onload = () => {
      clearTimeout(timeoutId)
      if (window.Razorpay) {
        script.dataset.rzpStatus = 'loaded'
        resolve(window.Razorpay)
      } else {
        razorpayLoadPromise = null
        script.dataset.rzpStatus = 'error'
        script.remove()
        reject(new Error('Razorpay SDK initialized unsuccessfully'))
      }
    }

    script.onerror = () => {
      clearTimeout(timeoutId)
      razorpayLoadPromise = null
      script.dataset.rzpStatus = 'error'
      script.remove()
      reject(new Error('Failed to load Razorpay SDK'))
    }

    document.head.appendChild(script)
  })

  return razorpayLoadPromise
}

export default loadRazorpaySdk
