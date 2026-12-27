export const CONTACT_DEFAULTS = {
  support_phone: '+91 76350 71221',
  support_hours: 'Daily 6 AM - 11 PM',
  support_email: 'support@ozomart.store',
  care_phone: '+91 91220 91220',
  care_email: 'support@ozosarthi.online',
  grievance_phone: '+91 6206359094',
  grievance_email: 'contact@ozomart.store',
}

/**
 * Resolves contact values with safe fallbacks so setting only support_phone
 * also covers Care/Grievance if those fields are left blank.
 */
export const resolveContactInfo = (contactConfig) => {
  const cfg = contactConfig || {}
  const supportPhone = cfg.support_phone?.trim() || CONTACT_DEFAULTS.support_phone
  const carePhone = cfg.care_phone?.trim() || cfg.support_phone?.trim() || CONTACT_DEFAULTS.care_phone
  const grievancePhone = cfg.grievance_phone?.trim() || cfg.support_phone?.trim() || CONTACT_DEFAULTS.grievance_phone

  return {
    supportPhone,
    supportHours: cfg.support_hours?.trim() || CONTACT_DEFAULTS.support_hours,
    supportEmail: cfg.support_email?.trim() || CONTACT_DEFAULTS.support_email,
    carePhone,
    careEmail: cfg.care_email?.trim() || CONTACT_DEFAULTS.care_email,
    grievancePhone,
    grievanceEmail: cfg.grievance_email?.trim() || CONTACT_DEFAULTS.grievance_email,
  }
}

export const toTelHref = (phone) => {
  const cleaned = String(phone || '').replace(/[^\d+]/g, '')
  return cleaned ? `tel:${cleaned}` : undefined
}

export const toMailComposeHref = (email) =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(String(email || '').trim())}`
