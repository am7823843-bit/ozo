import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js@2"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-admin-token, x-main-authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const AUDIO_MIME_TO_EXT: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
}

const DOC_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Dedicated Storage Supabase project (kxcfxuzphhppeifelizw) service client
    const storageUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const storageServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const storageAdmin = createClient(storageUrl, storageServiceKey)

    // Main Database Supabase project (ungxccwdondssatixzlz) public config for caller auth verification
    const mainUrl = Deno.env.get('MAIN_SUPABASE_URL') ?? 'https://ungxccwdondssatixzlz.supabase.co'
    const mainAnonKey = Deno.env.get('MAIN_SUPABASE_ANON_KEY') ?? ''

    const mainAuth = req.headers.get('x-main-authorization') || req.headers.get('authorization') || ''
    const xAdminToken = req.headers.get('x-admin-token') || ''

    const body = await req.json().catch(() => ({}))
    const { action } = body

    if (action === 'health') {
      return new Response(
        JSON.stringify({ success: true, vault: 'kxcfxuzphhppeifelizw', ready: Boolean(storageUrl && storageServiceKey && mainAnonKey) }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!mainAnonKey) {
      return new Response(
        JSON.stringify({ success: false, error: 'MAIN_SUPABASE_ANON_KEY secret is not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const forwardHeaders: Record<string, string> = {}
    if (mainAuth) forwardHeaders['Authorization'] = mainAuth
    if (xAdminToken) forwardHeaders['x-admin-token'] = xAdminToken

    // Authenticated client acting strictly with caller's RLS/JWT on Main DB
    const mainClient = createClient(mainUrl, mainAnonKey, {
      global: { headers: forwardHeaders }
    })

    // Check caller auth / admin identity upfront
    const [{ data: userData }, { data: isAdmin }] = await Promise.all([
      mainAuth ? mainClient.auth.getUser() : Promise.resolve({ data: { user: null } }),
      mainClient.rpc('is_admin')
    ])

    const callerUser = userData?.user || null

    // ── ACTION: get_document_upload_url (Care documents: doctor certificates require auth, patient-docs require valid mime/folder) ──
    if (action === 'get_document_upload_url') {
      const folder = body.folder === 'doctor-certificates' ? 'doctor-certificates' : 'patient-docs'
      if (folder === 'doctor-certificates' && !callerUser && !isAdmin) {
        return new Response(
          JSON.stringify({ success: false, error: 'Authentication required to upload doctor certificates or signatures' }),
          { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const rawMime = String(body.mimeType || 'image/jpeg').split(';')[0].trim().toLowerCase()
      const cleanMime = DOC_MIME_TO_EXT[rawMime] ? rawMime : 'image/jpeg'
      const ext = DOC_MIME_TO_EXT[cleanMime]
      const objectPath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${ext}`

      const { data: signedData, error: signErr } = await storageAdmin.storage
        .from('care-documents')
        .createSignedUploadUrl(objectPath)

      if (signErr || !signedData) {
        return new Response(
          JSON.stringify({ success: false, error: signErr?.message || 'Could not create document upload URL' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const { data: pubData } = storageAdmin.storage.from('care-documents').getPublicUrl(objectPath)

      return new Response(
        JSON.stringify({
          success: true,
          bucket: 'care-documents',
          path: objectPath,
          token: signedData.token,
          signedUrl: signedData.signedUrl,
          publicUrl: pubData?.publicUrl,
          mimeType: cleanMime
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // All recording actions require valid caller auth or Admin token
    if (!callerUser && !isAdmin) {
      return new Response(
        JSON.stringify({ success: false, error: 'Unauthorized session' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const appointmentId = body.appointmentId
    if (!appointmentId) {
      return new Response(
        JSON.stringify({ success: false, error: 'appointmentId is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Read appointment via caller's Main DB RLS (doctors can read own appts, admins can read all)
    const { data: apt, error: aptErr } = await mainClient
      .from('care_appointments')
      .select('id, doctor_id, recording_path, recording_mime_type, recording_duration_sec, recording_size_bytes, recorded_at, care_doctors(id, user_id)')
      .eq('id', appointmentId)
      .maybeSingle()

    if (aptErr || !apt) {
      return new Response(
        JSON.stringify({ success: false, error: 'Appointment not accessible or not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const isAssignedDoctor = Boolean(callerUser && apt.care_doctors?.user_id === callerUser.id)

    // ── ACTION: get_recording_upload_url ──
    if (action === 'get_recording_upload_url') {
      if (!isAssignedDoctor && !isAdmin) {
        return new Response(
          JSON.stringify({ success: false, error: 'Only the consulting doctor or admin can upload recordings' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const rawMime = String(body.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase()
      const cleanMime = AUDIO_MIME_TO_EXT[rawMime] ? rawMime : 'audio/webm'
      const ext = AUDIO_MIME_TO_EXT[cleanMime]
      const objectPath = `doctor_${apt.doctor_id}/${apt.id}_${Date.now()}.${ext}`

      const { data: signedData, error: signErr } = await storageAdmin.storage
        .from('care-recordings')
        .createSignedUploadUrl(objectPath)

      if (signErr || !signedData) {
        return new Response(
          JSON.stringify({ success: false, error: signErr?.message || 'Failed to create signed upload URL' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(
        JSON.stringify({
          success: true,
          bucket: 'care-recordings',
          path: objectPath,
          token: signedData.token,
          signedUrl: signedData.signedUrl,
          mimeType: cleanMime
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // ── ACTION: get_recording_playback_url (Admin only) ──
    if (action === 'get_recording_playback_url') {
      if (!isAdmin) {
        return new Response(
          JSON.stringify({ success: false, error: 'Admin privileges required to play consultation audio' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      if (!apt.recording_path) {
        return new Response(
          JSON.stringify({ success: false, error: 'No recording found for this appointment' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const { data: signedPlay, error: playErr } = await storageAdmin.storage
        .from('care-recordings')
        .createSignedUrl(apt.recording_path, 3600)

      if (playErr || !signedPlay?.signedUrl) {
        return new Response(
          JSON.stringify({ success: false, error: playErr?.message || 'Failed to generate playback URL' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(
        JSON.stringify({
          success: true,
          signedUrl: signedPlay.signedUrl,
          path: apt.recording_path,
          mimeType: apt.recording_mime_type || 'audio/webm',
          durationSec: apt.recording_duration_sec || 0,
          sizeBytes: apt.recording_size_bytes || 0,
          recordedAt: apt.recorded_at
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // ── ACTION: delete_recording (Admin only) ──
    if (action === 'delete_recording') {
      if (!isAdmin) {
        return new Response(
          JSON.stringify({ success: false, error: 'Admin privileges required' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      if (apt.recording_path) {
        await storageAdmin.storage.from('care-recordings').remove([apt.recording_path])
      }

      return new Response(
        JSON.stringify({ success: true }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    return new Response(
      JSON.stringify({ success: false, error: `Unknown action: ${action}` }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err: any) {
    console.error('[CareVault] Error:', err)
    return new Response(
      JSON.stringify({ success: false, error: err.message || 'Server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
