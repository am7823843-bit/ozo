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

export const DEFAULT_CLINIC_PRO_FEATURES = {
  require_pro_for_in_clinic: true,
  pro_address_map_enabled: true,
  pro_contact_buttons_enabled: true,
  pro_priority_listing_enabled: true,
  pro_clinic_notice_enabled: true,
  pro_reduced_commission_enabled: true,
  pro_commission_pct: 2,
  pro_clinic_gallery_enabled: true,
  pro_rx_branding_enabled: true,
  free_tier_quota_enabled: true,
  free_tier_monthly_limit: 30,
  pro_analytics_enabled: true
}

/**
 * Normalizes the Clinic Pro plans & toggleable Admin feature matrix stored inside `care_payment_config`.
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

  const rawFeat = carePaymentConfig?.clinic_pro_features || {}
  const features = {
    require_pro_for_in_clinic: rawFeat.require_pro_for_in_clinic !== false,
    pro_address_map_enabled: rawFeat.pro_address_map_enabled !== false,
    pro_contact_buttons_enabled: rawFeat.pro_contact_buttons_enabled !== false,
    pro_priority_listing_enabled: rawFeat.pro_priority_listing_enabled !== false,
    pro_clinic_notice_enabled: rawFeat.pro_clinic_notice_enabled !== false,
    pro_reduced_commission_enabled: rawFeat.pro_reduced_commission_enabled !== false,
    pro_commission_pct: Math.max(0, Math.min(90, Number(rawFeat.pro_commission_pct ?? DEFAULT_CLINIC_PRO_FEATURES.pro_commission_pct) || 0)),
    pro_clinic_gallery_enabled: rawFeat.pro_clinic_gallery_enabled !== false,
    pro_rx_branding_enabled: rawFeat.pro_rx_branding_enabled !== false,
    free_tier_quota_enabled: rawFeat.free_tier_quota_enabled !== false,
    free_tier_monthly_limit: Math.max(1, Math.round(Number(rawFeat.free_tier_monthly_limit ?? DEFAULT_CLINIC_PRO_FEATURES.free_tier_monthly_limit) || 30)),
    pro_analytics_enabled: rawFeat.pro_analytics_enabled !== false
  }

  return { enabled, plans, features }
}

/**
 * Builds human-readable benefits list dynamically from Admin toggles so Doctors only see features Admin has enabled.
 */
export function getEnabledProBenefits(carePaymentConfig) {
  const { features } = normalizeReceptionConfig(carePaymentConfig)
  const list = []
  if (features.require_pro_for_in_clinic) {
    list.push('Unlock In-Clinic OPD Timings & Token Bookings (plus Video Consults)')
  }
  if (features.pro_address_map_enabled) {
    list.push('Exact Clinic Address, Landmark & GPS Maps Directions visible publicly')
  }
  if (features.pro_contact_buttons_enabled) {
    list.push('Direct Call Clinic & WhatsApp Reception buttons on profile')
  }
  if (features.pro_reduced_commission_enabled) {
    list.push(`Reduced Platform Commission (${features.pro_commission_pct}% instead of standard cut)`)
  }
  if (features.free_tier_quota_enabled) {
    list.push(`Unlimited Monthly Bookings (vs ${features.free_tier_monthly_limit}/month Free limit)`)
  }
  if (features.pro_clinic_gallery_enabled) {
    list.push('Clinic Photo Gallery (up to 4 photos of clinic & consultation room)')
  }
  if (features.pro_rx_branding_enabled) {
    list.push('Custom Clinic Logo & Re-Book QR Code printed on every Digital Rx')
  }
  if (features.pro_priority_listing_enabled) {
    list.push('Priority top placement in patient search + Pro Clinic badge')
  }
  if (features.pro_clinic_notice_enabled) {
    list.push('Custom Public Clinic Announcement banner on profile')
  }
  if (features.pro_analytics_enabled) {
    list.push('Monthly Profile Views, Call, WhatsApp & Map Click Analytics')
  }
  return list
}

/**
 * Checks whether the doctor currently holds an unexpired Clinic Pro entitlement.
 */
export function hasActiveReceptionSubscription(doctor) {
  if (doctor?.is_reception_pro === true) return true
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
 * Checks whether In-Clinic OPD timings & booking are allowed for this doctor.
 */
export function isInClinicAllowedForDoctor(doctor, features = DEFAULT_CLINIC_PRO_FEATURES) {
  if (typeof doctor?.in_clinic_allowed === 'boolean') return doctor.in_clinic_allowed
  if (features?.require_pro_for_in_clinic === false) return true
  return hasActiveReceptionSubscription(doctor)
}

/**
 * Public gate for showing pre-booking Call Clinic & WhatsApp links on DoctorProfilePage.
 */
export function shouldShowReceptionDesk(doctor, features = DEFAULT_CLINIC_PRO_FEATURES) {
  if (features?.pro_contact_buttons_enabled === false) return false
  return Boolean(
    doctor?.phone &&
    doctor?.show_reception_contact === true &&
    hasActiveReceptionSubscription(doctor)
  )
}

/**
 * Checks whether the public clinic address & Google Maps navigation link may be shown before booking.
 */
export function shouldShowPublicClinicAddress(doctor, features = DEFAULT_CLINIC_PRO_FEATURES) {
  if (!doctor?.clinic_address) return false
  if (hasActiveReceptionSubscription(doctor)) {
    return Boolean(doctor?.show_reception_contact === true && features?.pro_address_map_enabled !== false)
  }
  return features?.require_pro_for_in_clinic === false
}
