/**
 * Dynamic loader & preconnector for Razorpay Checkout SDK.
 * Shares a single in-flight promise so background preloading and click-time
 * invocation never inject duplicate script tags or block sequentially.
 */
let razorpayLoadPromise = null
let preconnected = false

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
    link.crossOrigin = 'anonymous'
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
      if (window.Razorpay) return resolve(window.Razorpay)
      existing.addEventListener('load', () => resolve(window.Razorpay))
      existing.addEventListener('error', () => {
        razorpayLoadPromise = null
        reject(new Error('Failed to load Razorpay SDK'))
      })
      return
    }

    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => {
      resolve(window.Razorpay)
    }
    script.onerror = () => {
      razorpayLoadPromise = null
      reject(new Error('Failed to load Razorpay SDK'))
    }
    document.head.appendChild(script)
  })

  return razorpayLoadPromise
}

export default loadRazorpaySdk
