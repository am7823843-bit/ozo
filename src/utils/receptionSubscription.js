export const DEFAULT_RECEPTION_DESK_PLANS = [
  {
    id: 'monthly',
    name: 'Monthly Clinic Pro',
    duration_days: 30,
    price: 299,
    badge: 'Starter',
    enabled: true
  },
  {
    id: 'quarterly',
    name: 'Quarterly Clinic Pro',
    duration_days: 90,
    price: 749,
    badge: 'Popular',
    enabled: true
  },
  {
    id: 'yearly',
    name: 'Annual Clinic Pro',
    duration_days: 365,
    price: 2499,
    badge: 'Best Value',
    enabled: true
  }
]

export const CLINIC_PRO_BENEFITS = [
  'Show exact Clinic Address, Landmark & 1-Tap Google Maps Directions publicly',
  'Direct Call Clinic & WhatsApp Reception buttons on profile',
  'Priority top placement in patient doctor search + Pro Clinic badge',
  'Custom Public Clinic Notice banner (camps, walk-in hours & clinic updates)'
]

/**
 * Normalizes the Reception Desk add-on configuration stored inside `care_payment_config`.
 * Ensures Admin custom pricing overrides cleanly merge onto defaults.
 */
export function normalizeReceptionConfig(carePaymentConfig) {
  const enabled = carePaymentConfig?.reception_desk_addon_enabled !== false
  const configured = Array.isArray(carePaymentConfig?.reception_desk_plans)
    ? carePaymentConfig.reception_desk_plans
    : []

  const plans = DEFAULT_RECEPTION_DESK_PLANS.map((defPlan) => {
    const match = configured.find((p) => p?.id === defPlan.id)
    return {
      ...defPlan,
      ...(match || {}),
      duration_days: Math.max(1, Math.round(Number(match?.duration_days ?? defPlan.duration_days) || defPlan.duration_days)),
      price: Math.max(0, Math.round(Number(match?.price ?? defPlan.price) || 0)),
      enabled: match ? match.enabled !== false : defPlan.enabled
    }
  })

  return { enabled, plans }
}

/**
 * Checks whether the doctor currently holds an unexpired Reception Desk add-on entitlement.
 */
export function hasActiveReceptionSubscription(doctor) {
  if (!doctor?.reception_desk_expires_at) return false
  const expMs = new Date(doctor.reception_desk_expires_at).getTime()
  return Number.isFinite(expMs) && expMs > Date.now()
}

/**
 * Returns remaining whole days on an active subscription (0 if inactive/expired).
 */
export function getReceptionDaysRemaining(expiresAt) {
  if (!expiresAt) return 0
  const diffMs = new Date(expiresAt).getTime() - Date.now()
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 0
  return Math.max(1, Math.ceil(diffMs / 86400000))
}

/**
 * Public gate for showing pre-booking Call Clinic, WhatsApp, exact Clinic Address, Maps Directions & Clinic Notice.
 * Requires active paid/granted Clinic Pro subscription AND doctor opt-in toggle ON.
 */
export function shouldShowReceptionDesk(doctor) {
  return Boolean(
    doctor?.phone &&
    doctor?.show_reception_contact === true &&
    hasActiveReceptionSubscription(doctor)
  )
}

/**
 * Checks whether the public clinic address & Google Maps navigation link may be shown before booking.
 */
export function shouldShowPublicClinicAddress(doctor) {
  return Boolean(
    doctor?.clinic_address &&
    doctor?.show_reception_contact === true &&
    hasActiveReceptionSubscription(doctor)
  )
}
