import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js@2"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-admin-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const MIME_TO_EXT: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization') ?? ''
    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, error: 'Missing Authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)

    const xAdminToken = req.headers.get('x-admin-token') ?? ''
    const supabaseClient = createClient(
      supabaseUrl,
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: xAdminToken
            ? { Authorization: authHeader, 'x-admin-token': xAdminToken }
            : { Authorization: authHeader }
        }
      }
    )

    const { data: { user }, error: userError } = await supabaseClient.auth.getUser()
    const { data: isAdmin } = await supabaseClient.rpc('is_admin')

    if ((userError || !user) && !isAdmin) {
      return new Response(
        JSON.stringify({ success: false, error: 'Unauthorized session' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const body = await req.json()
    const { action, appointmentId } = body

    if (!appointmentId) {
      return new Response(
        JSON.stringify({ success: false, error: 'appointmentId is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const { data: apt, error: aptErr } = await supabaseAdmin
      .from('care_appointments')
      .select('*, care_doctors(id, user_id, full_name)')
      .eq('id', appointmentId)
      .maybeSingle()

    if (aptErr || !apt) {
      return new Response(
        JSON.stringify({ success: false, error: 'Appointment not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const isAssignedDoctor = Boolean(user && apt.care_doctors?.user_id === user.id)

    // ── ACTION 1: get_upload_url (Doctor of this visit or Admin) ──
    if (action === 'get_upload_url') {
      if (!isAssignedDoctor && !isAdmin) {
        return new Response(
          JSON.stringify({ success: false, error: 'Only the consulting doctor or admin can save recordings' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const incomingBytes = Math.max(0, Math.round(Number(body.sizeBytes) || 0))
      const { data: usageData } = await supabaseAdmin.rpc('get_primary_storage_usage')
      const totalBytes = Number(usageData?.total_bytes ?? 0)
      const limitBytes = Number(usageData?.limit_bytes ?? 209715200) // 200 MB

      if (totalBytes + incomingBytes >= limitBytes) {
        return new Response(
          JSON.stringify({
            success: true,
            overflowRequired: true,
            primaryUsageBytes: totalBytes,
            limitBytes
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const rawMime = String(body.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase()
      const cleanMime = MIME_TO_EXT[rawMime] ? rawMime : 'audio/webm'
      const ext = MIME_TO_EXT[cleanMime]
      const objectPath = `doctor_${apt.doctor_id}/${apt.id}_${Date.now()}.${ext}`

      const { data: signedData, error: signErr } = await supabaseAdmin.storage
        .from('care-recordings')
        .createSignedUploadUrl(objectPath)

      if (signErr || !signedData) {
        return new Response(
          JSON.stringify({ success: false, error: signErr?.message || 'Failed to create upload URL' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(
        JSON.stringify({
          success: true,
          path: objectPath,
          token: signedData.token,
          signedUrl: signedData.signedUrl,
          mimeType: cleanMime
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // ── ACTION 2: confirm_recording (Save verified metadata on appointment) ──
    if (action === 'confirm_recording') {
      if (!isAssignedDoctor && !isAdmin) {
        return new Response(
          JSON.stringify({ success: false, error: 'Forbidden' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const objectPath = String(body.path || '')
      const expectedPrefix = `doctor_${apt.doctor_id}/${apt.id}_`
      if (!objectPath.startsWith(expectedPrefix)) {
        return new Response(
          JSON.stringify({ success: false, error: 'Invalid recording object path' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const rawMime = String(body.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase()
      const cleanMime = MIME_TO_EXT[rawMime] ? rawMime : 'audio/webm'
      const durationSec = Math.max(0, Math.round(Number(body.durationSec) || 0))
      const sizeBytes = Math.max(0, Math.round(Number(body.sizeBytes) || 0))

      const { data: updated, error: updErr } = await supabaseAdmin
        .from('care_appointments')
        .update({
          recording_storage_project: 'primary',
          recording_path: objectPath,
          recording_mime_type: cleanMime,
          recording_duration_sec: durationSec,
          recording_size_bytes: sizeBytes,
          recorded_at: new Date().toISOString()
        })
        .eq('id', apt.id)
        .select('id, recording_path, recording_mime_type, recording_duration_sec, recording_size_bytes, recorded_at')
        .single()

      if (updErr) {
        return new Response(
          JSON.stringify({ success: false, error: updErr.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(
        JSON.stringify({ success: true, recording: updated }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // ── ACTION 3: get_playback_url (Admin-only temporary signed playback URL) ──
    if (action === 'get_playback_url') {
      if (!isAdmin) {
        return new Response(
          JSON.stringify({ success: false, error: 'Admin access required to play consultation recordings' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      if (!apt.recording_path) {
        return new Response(
          JSON.stringify({ success: false, error: 'No audio recording found for this appointment' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const { data: signedPlay, error: playErr } = await supabaseAdmin.storage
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
          mimeType: apt.recording_mime_type || 'audio/webm',
          durationSec: apt.recording_duration_sec || 0,
          sizeBytes: apt.recording_size_bytes || 0,
          recordedAt: apt.recorded_at
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // ── ACTION 4: delete_recording (Admin cleanup to save storage) ──
    if (action === 'delete_recording') {
      if (!isAdmin) {
        return new Response(
          JSON.stringify({ success: false, error: 'Admin privileges required' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      if (apt.recording_path) {
        await supabaseAdmin.storage.from('care-recordings').remove([apt.recording_path])
      }

      await supabaseAdmin
        .from('care_appointments')
        .update({
          recording_path: null,
          recording_mime_type: null,
          recording_duration_sec: 0,
          recording_size_bytes: 0,
          recorded_at: null
        })
        .eq('id', apt.id)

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
    console.error('[CareRecording] Error:', err)
    return new Response(
      JSON.stringify({ success: false, error: err.message || 'Server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
