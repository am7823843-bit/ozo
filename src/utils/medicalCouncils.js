import { uploadCareAssetWithOverflow } from './careVault'

export const NMC_IMR_URL = 'https://nmc.org.in/information-desk/indian-medical-register'
export const NMC_NMR_URL = 'https://nmr-nmc.abdm.gov.in/nmr/v3'
export const ABDM_HPR_URL = 'https://hpr.abdm.gov.in/'

export const STATE_MEDICAL_COUNCILS = [
  { value: 'Bihar', label: 'Bihar Council of Medical Registration (BCMR)', portalUrl: 'https://bcmr.net.in/' },
  { value: 'Jharkhand', label: 'Jharkhand Medical Council', portalUrl: null },
  { value: 'Uttar Pradesh', label: 'Uttar Pradesh Medical Council', portalUrl: 'https://www.upmedicalcouncil.org/' },
  { value: 'Delhi', label: 'Delhi Medical Council (DMC)', portalUrl: 'https://delhimedicalcouncil.org/' },
  { value: 'Maharashtra', label: 'Maharashtra Medical Council (MMC)', portalUrl: 'https://www.maharashtramedicalcouncil.in/' },
  { value: 'West Bengal', label: 'West Bengal Medical Council (WBMC)', portalUrl: 'https://www.wbmc.in/' },
  { value: 'Karnataka', label: 'Karnataka Medical Council (KMC)', portalUrl: 'https://www.karnatakamedicalcouncil.com/' },
  { value: 'Tamil Nadu', label: 'Tamil Nadu Medical Council (TNMC)', portalUrl: 'https://www.tamilnadumedicalcouncil.org/' },
  { value: 'Rajasthan', label: 'Rajasthan Medical Council (RMC)', portalUrl: null },
  { value: 'Madhya Pradesh', label: 'Madhya Pradesh Medical Council', portalUrl: null },
  { value: 'Gujarat', label: 'Gujarat Medical Council', portalUrl: 'https://gmcgujarat.org/' },
  { value: 'Andhra Pradesh', label: 'Andhra Pradesh Medical Council', portalUrl: null },
  { value: 'Telangana', label: 'Telangana State Medical Council', portalUrl: null },
  { value: 'Kerala', label: 'Travancore-Cochin Medical Council (Kerala)', portalUrl: null },
  { value: 'Odisha', label: 'Odisha Council of Medical Registration', portalUrl: null },
  { value: 'Punjab', label: 'Punjab Medical Council', portalUrl: null },
  { value: 'Haryana', label: 'Haryana Medical Council', portalUrl: null },
  { value: 'Assam', label: 'Assam Council of Medical Registration', portalUrl: null },
  { value: 'Uttarakhand', label: 'Uttarakhand Medical Council', portalUrl: null },
  { value: 'Chhattisgarh', label: 'Chhattisgarh Medical Council', portalUrl: null },
  { value: 'NMC', label: 'National Medical Commission (NMC / Direct)', portalUrl: NMC_IMR_URL },
  { value: 'Other', label: 'Other State Medical Council', portalUrl: null }
]

/**
 * Returns official lookup URLs for a given State Medical Council string.
 */
export function getCouncilVerificationLinks(councilState = '') {
  const normalized = String(councilState || '').trim().toLowerCase()
  const match = STATE_MEDICAL_COUNCILS.find(
    (c) =>
      c.value.toLowerCase() === normalized ||
      c.label.toLowerCase().includes(normalized) && normalized.length > 2
  )

  return {
    nmcUrl: NMC_IMR_URL,
    nmrUrl: NMC_NMR_URL,
    hprUrl: ABDM_HPR_URL,
    stateCouncilUrl: match?.portalUrl || null,
    stateCouncilLabel: match?.label || (councilState ? `${councilState} Medical Council` : 'State Medical Council')
  }
}

const ALLOWED_CERT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf'
])
const MAX_CERT_BYTES = 10 * 1024 * 1024 // 10 MB (matches care-documents bucket limit)

/**
 * Uploads a doctor's Medical Council Registration Certificate (image or PDF)
 * to the `care-documents` Supabase storage bucket and returns its public URL.
 */
export async function uploadDoctorCertificate(file) {
  return uploadDoctorAsset(file, 'doctor-certificates', ['jpg', 'jpeg', 'png', 'webp', 'pdf'])
}

export async function uploadDoctorImageAsset(file, prefix = 'doctor-avatars') {
  return uploadDoctorAsset(file, 'doctor-certificates', ['jpg', 'jpeg', 'png', 'webp'], prefix)
}

async function uploadDoctorAsset(file, folder = 'doctor-certificates', allowedExts = ['jpg', 'jpeg', 'png', 'webp', 'pdf'], namePrefix = 'cert') {
  if (!file) throw new Error('No file selected')

  const mime = (file.type || '').toLowerCase()
  const ext = (file.name || '').split('.').pop()?.toLowerCase() || ''
  const isAllowedExt = allowedExts.includes(ext)
  const isAllowedMime =
    ALLOWED_CERT_MIME_TYPES.has(mime) &&
    (allowedExts.includes('pdf') || mime !== 'application/pdf')

  if (!isAllowedMime && !isAllowedExt) {
    throw new Error(`Allowed formats: ${allowedExts.map((e) => e.toUpperCase()).join(', ')}`)
  }

  if (file.size > MAX_CERT_BYTES) {
    throw new Error('File size must be 10 MB or smaller')
  }

  const safeExt = isAllowedExt ? ext : (file.type === 'application/pdf' ? 'pdf' : 'jpg')
  const filePath = `${folder}/${namePrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`
  const contentType = file.type || (safeExt === 'pdf' ? 'application/pdf' : 'image/jpeg')

  const { publicUrl } = await uploadCareAssetWithOverflow({
    folder,
    file,
    filePath,
    contentType
  })

  if (!publicUrl) {
    throw new Error('Failed to generate uploaded file URL')
  }

  return publicUrl
}
