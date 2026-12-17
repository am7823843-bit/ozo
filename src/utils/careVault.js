import { supabase, supabaseAdmin } from '../lib/supabase'

export const PRIMARY_STORAGE_LIMIT_BYTES = 200 * 1024 * 1024 // 200 MB cap on primary Supabase
export const CARE_VAULT_ORIGIN =
  import.meta.env.VITE_CARE_VAULT_SUPABASE_URL || 'https://kxcfxuzphhppeifelizw.supabase.co'
export const CARE_VAULT_EDGE_URL =
  import.meta.env.VITE_CARE_VAULT_URL ||
  `${CARE_VAULT_ORIGIN}/functions/v1/care-vault`
const SUPABASE_PROXY_BASE = (import.meta.env.VITE_SUPABASE_URL || '/api/proxy').replace(/\/+$/, '')
export const CARE_VAULT_PROXY_PREFIX = `${SUPABASE_PROXY_BASE}/__vault`

function toVaultProxyUrl(directUrl) {
  if (!directUrl || typeof directUrl !== 'string') return directUrl
  if (directUrl.startsWith(CARE_VAULT_ORIGIN)) {
    return `${CARE_VAULT_PROXY_PREFIX}${directUrl.slice(CARE_VAULT_ORIGIN.length)}`
  }
  return directUrl
}

async function getCallerAuthHeaders() {
  const headers = { 'Content-Type': 'application/json' }
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (session?.access_token) {
      headers['x-main-authorization'] = `Bearer ${session.access_token}`
    }
  } catch {}

  if (typeof window !== 'undefined') {
    const adminToken =
      sessionStorage.getItem('ozo-admin-token') || localStorage.getItem('ozo-admin-token')
    if (adminToken) {
      headers['x-admin-token'] = adminToken
    }
  }
  return headers
}

async function fetchWithVaultProxyFallback(url, init) {
  try {
    return await fetch(url, init)
  } catch (err) {
    const proxyUrl = toVaultProxyUrl(url)
    if (proxyUrl && proxyUrl !== url) {
      return await fetch(proxyUrl, init)
    }
    throw err
  }
}

async function invokeVault(payload) {
  const headers = await getCallerAuthHeaders()
  const res = await fetchWithVaultProxyFallback(CARE_VAULT_EDGE_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload)
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || `Vault request failed (${res.status})`)
  }
  return data
}

async function uploadBlobToSignedUrl(signedUrl, blob) {
  const makeForm = () => {
    const form = new FormData()
    form.append('cacheControl', '3600')
    form.append('', blob)
    return form
  }

  let res
  try {
    res = await fetch(signedUrl, {
      method: 'PUT',
      headers: { 'x-upsert': 'true' },
      body: makeForm()
    })
  } catch {
    const proxied = toVaultProxyUrl(signedUrl)
    if (proxied === signedUrl) throw new Error('Signed upload network error')
    res = await fetch(proxied, {
      method: 'PUT',
      headers: { 'x-upsert': 'true' },
      body: makeForm()
    })
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    throw new Error(errText || `Signed upload failed (${res.status})`)
  }
}

export async function fetchPrimaryStorageUsage() {
  try {
    const { data, error } = await supabase.rpc('get_primary_storage_usage')
    if (error || !data) {
      return {
        totalBytes: 0,
        careBytes: 0,
        limitBytes: PRIMARY_STORAGE_LIMIT_BYTES,
        isPrimaryFull: false
      }
    }
    return {
      totalBytes: Number(data.total_bytes ?? 0),
      careBytes: Number(data.care_bytes ?? 0),
      limitBytes: Number(data.limit_bytes ?? PRIMARY_STORAGE_LIMIT_BYTES),
      isPrimaryFull: Boolean(data.is_primary_full)
    }
  } catch {
    return {
      totalBytes: 0,
      careBytes: 0,
      limitBytes: PRIMARY_STORAGE_LIMIT_BYTES,
      isPrimaryFull: false
    }
  }
}

/**
 * Saves consultation audio to Primary Supabase while under 200 MB;
 * automatically spills over to the dedicated overflow Vault project (kxcfxuzphhppeifelizw)
 * when Primary reaches 200 MB or if Primary upload fails.
 */
export async function uploadConsultationRecording({
  appointmentId,
  blob,
  mimeType = 'audio/webm',
  durationSec = 0
}) {
  const cleanMime = String(mimeType || 'audio/webm').split(';')[0].trim()

  // 1. Try Primary Supabase first (unless >= 200 MB)
  try {
    const { data: urlData, error: urlErr } = await supabase.functions.invoke('care-recording', {
      body: {
        action: 'get_upload_url',
        appointmentId,
        mimeType: cleanMime,
        sizeBytes: blob.size
      }
    })

    if (!urlErr && urlData?.success && !urlData.overflowRequired && urlData.token && urlData.path) {
      const { error: uploadErr } = await supabase.storage
        .from('care-recordings')
        .uploadToSignedUrl(urlData.path, urlData.token, blob, {
          contentType: cleanMime
        })

      if (!uploadErr) {
        const { data: confirmData, error: confirmErr } = await supabase.functions.invoke('care-recording', {
          body: {
            action: 'confirm_recording',
            appointmentId,
            path: urlData.path,
            mimeType: cleanMime,
            durationSec,
            sizeBytes: blob.size
          }
        })

        if (!confirmErr && confirmData?.success) {
          return { storageProject: 'primary', path: urlData.path }
        }
      }
    }
  } catch (primaryErr) {
    console.warn('[CareVault] Primary recording store unavailable/full, falling back to overflow vault:', primaryErr)
  }

  // 2. Overflow / Fallback -> Dedicated Vault Supabase (kxcfxuzphhppeifelizw)
  const vaultUpload = await invokeVault({
    action: 'get_recording_upload_url',
    appointmentId,
    mimeType: cleanMime
  })

  await uploadBlobToSignedUrl(vaultUpload.signedUrl, blob)

  const { error: saveErr } = await supabase.rpc('save_care_appointment_recording', {
    p_appointment_id: appointmentId,
    p_storage_project: 'external_kxc',
    p_recording_path: vaultUpload.path,
    p_mime_type: cleanMime,
    p_duration_sec: Math.max(0, Math.round(Number(durationSec) || 0)),
    p_size_bytes: Math.max(0, Math.round(Number(blob.size) || 0))
  })

  if (saveErr) throw saveErr
  return { storageProject: 'external_kxc', path: vaultUpload.path }
}

/**
 * Uploads Care documents (Patient medical reports, Doctor Council Certificates)
 * to Primary `care-documents` while under 200 MB, automatically overflowing to `kxcfxuzphhppeifelizw` after 200 MB.
 */
export async function uploadCareAssetWithOverflow({ folder = 'patient-docs', file, filePath, contentType }) {
  const usage = await fetchPrimaryStorageUsage()
  const willExceedPrimary = usage.totalBytes + (file?.size || 0) >= usage.limitBytes

  if (!willExceedPrimary) {
    try {
      const { error } = await supabase.storage
        .from('care-documents')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: false,
          contentType
        })

      if (!error) {
        const { data: pubData } = supabase.storage.from('care-documents').getPublicUrl(filePath)
        if (pubData?.publicUrl) {
          return { publicUrl: pubData.publicUrl, storageProject: 'primary' }
        }
      }
    } catch (primaryErr) {
      console.warn('[CareVault] Primary document upload fallback to external vault:', primaryErr)
    }
  }

  // Overflow / Fallback to kxcfxuzphhppeifelizw
  const docUpload = await invokeVault({
    action: 'get_document_upload_url',
    folder,
    mimeType: contentType || file.type || 'image/jpeg'
  })

  await uploadBlobToSignedUrl(docUpload.signedUrl, file)
  return { publicUrl: docUpload.publicUrl, storageProject: 'external_kxc' }
}

export async function getRecordingPlaybackUrl(appointment) {
  if (!appointment?.id || !appointment?.recording_path) {
    throw new Error('No audio recording available for this appointment')
  }

  if (appointment.recording_storage_project === 'external_kxc') {
    const data = await invokeVault({
      action: 'get_recording_playback_url',
      appointmentId: appointment.id
    })
    return data.signedUrl
  }

  const { data, error } = await supabaseAdmin.functions.invoke('care-recording', {
    body: { action: 'get_playback_url', appointmentId: appointment.id }
  })
  if (error || !data?.success || !data?.signedUrl) {
    throw new Error(error?.message || data?.error || 'Could not load audio recording')
  }
  return data.signedUrl
}

export async function deleteStoredRecording(appointment) {
  if (!appointment?.id) throw new Error('Appointment ID required')

  if (appointment.recording_storage_project === 'external_kxc') {
    await invokeVault({
      action: 'delete_recording',
      appointmentId: appointment.id
    })
    const { error } = await supabaseAdmin.rpc('clear_care_appointment_recording', {
      p_appointment_id: appointment.id
    })
    if (error) throw error
    return true
  }

  const { data, error } = await supabaseAdmin.functions.invoke('care-recording', {
    body: { action: 'delete_recording', appointmentId: appointment.id }
  })
  if (error || !data?.success) {
    throw new Error(error?.message || data?.error || 'Failed to delete recording')
  }
  return true
}
