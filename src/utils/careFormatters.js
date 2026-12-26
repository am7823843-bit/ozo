/**
 * Shared paise-safe currency helpers for OzoSarthi Admin & Doctor Portal.
 */

export const roundMoney = (val) => Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100

/**
 * Formats an INR value cleanly: omits decimals for whole rupees (₹500),
 * shows exact 2 paise digits when fractional (₹0.20, ₹0.80).
 */
export const formatINR = (val) => {
  const num = roundMoney(val)
  const hasFraction = Math.abs(num % 1) > 0.001
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2
  })}`
}

/**
 * Computes exact paise-level commission & doctor net share for a gross fee.
 */
export const calcCommissionSplit = (gross, commissionPct) => {
  const g = Math.max(0, roundMoney(gross))
  const pct = Math.max(0, Number(commissionPct || 0))
  const commission = roundMoney((g * pct) / 100)
  const doctorNet = Math.max(0, roundMoney(g - commission))
  return { gross: g, commission, doctorNet }
}
