import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'

const PREFERRED_MIMES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4'
]

function pickSupportedAudioMime() {
  if (typeof MediaRecorder === 'undefined') return ''
  for (const mime of PREFERRED_MIMES) {
    if (MediaRecorder.isTypeSupported?.(mime)) return mime
  }
  return ''
}

/**
 * Automatically mixes local (Doctor) and remote (Patient) WebRTC audio tracks
 * into a compact (~24 kbps, ~180 KB/min) audio recording and uploads it securely
 * via the `care-recording` Edge Function into private `care-recordings` storage.
 */
export function useCareAudioRecorder({ appointmentId, localStream, remoteStream, isConnected }) {
  const [isRecording, setIsRecording] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [recordingStatus, setRecordingStatus] = useState('idle') // 'idle' | 'recording' | 'uploading' | 'saved' | 'error'
  const [recordingSeconds, setRecordingSeconds] = useState(0)

  const audioCtxRef = useRef(null)
  const destNodeRef = useRef(null)
  const connectedTrackIdsRef = useRef(new Set())
  const mediaRecorderRef = useRef(null)
  const chunksRef = useRef([])
  const mimeTypeRef = useRef('audio/webm')
  const startedAtRef = useRef(null)
  const timerRef = useRef(null)
  const hasUploadedRef = useRef(false)

  const attachAudioStreamTracks = useCallback((stream) => {
    const ctx = audioCtxRef.current
    const dest = destNodeRef.current
    if (!ctx || !dest || !stream) return

    const audioTracks = stream.getAudioTracks?.() || []
    audioTracks.forEach((track) => {
      if (!track || track.readyState === 'ended') return
      if (connectedTrackIdsRef.current.has(track.id)) return
      try {
        const singleTrackStream = new MediaStream([track])
        const source = ctx.createMediaStreamSource(singleTrackStream)
        source.connect(dest)
        connectedTrackIdsRef.current.add(track.id)
      } catch (err) {
        console.warn('[CareAudioRecorder] Track connect skipped:', err)
      }
    })
  }, [])

  // Connect remote audio tracks dynamically if patient joins/reconnects mid-call
  useEffect(() => {
    if (isRecording && remoteStream) {
      attachAudioStreamTracks(remoteStream)
    }
  }, [isRecording, remoteStream, attachAudioStreamTracks])

  useEffect(() => {
    if (isRecording && localStream) {
      attachAudioStreamTracks(localStream)
    }
  }, [isRecording, localStream, attachAudioStreamTracks])

  const startRecording = useCallback(async () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') return
    if (typeof MediaRecorder === 'undefined') return
    if (!localStream && !remoteStream) return

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) return

      const ctx = new AudioCtx()
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {})
      }
      const dest = ctx.createMediaStreamDestination()
      audioCtxRef.current = ctx
      destNodeRef.current = dest
      connectedTrackIdsRef.current.clear()

      if (localStream) attachAudioStreamTracks(localStream)
      if (remoteStream) attachAudioStreamTracks(remoteStream)

      const mime = pickSupportedAudioMime()
      mimeTypeRef.current = mime || 'audio/webm'

      const recorderOptions = mime
        ? { mimeType: mime, audioBitsPerSecond: 24000 }
        : { audioBitsPerSecond: 24000 }

      const recorder = new MediaRecorder(dest.stream, recorderOptions)
      chunksRef.current = []
      hasUploadedRef.current = false
      startedAtRef.current = Date.now()

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }

      recorder.start(5000) // collect 5s chunks safely
      mediaRecorderRef.current = recorder
      setIsRecording(true)
      setRecordingStatus('recording')
      setRecordingSeconds(0)

      if (timerRef.current) clearInterval(timerRef.current)
      timerRef.current = setInterval(() => {
        if (startedAtRef.current) {
          setRecordingSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000))
        }
      }, 1000)
    } catch (err) {
      console.warn('[CareAudioRecorder] Failed to start:', err)
      setRecordingStatus('error')
    }
  }, [localStream, remoteStream, attachAudioStreamTracks])

  // Auto-start when WebRTC call connects
  useEffect(() => {
    if (isConnected && appointmentId && !isRecording && !hasUploadedRef.current) {
      startRecording()
    }
  }, [isConnected, appointmentId, isRecording, startRecording])

  const cleanupAudioContext = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    connectedTrackIdsRef.current.clear()
    destNodeRef.current = null
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
  }, [])

  const stopAndUploadRecording = useCallback(async () => {
    const recorder = mediaRecorderRef.current
    if (!recorder || hasUploadedRef.current) {
      cleanupAudioContext()
      return false
    }

    hasUploadedRef.current = true
    setIsRecording(false)

    const elapsedSec = startedAtRef.current
      ? Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
      : recordingSeconds

    const blob = await new Promise((resolve) => {
      if (recorder.state === 'inactive') {
        resolve(new Blob(chunksRef.current, { type: mimeTypeRef.current }))
        return
      }
      recorder.onstop = () => {
        resolve(new Blob(chunksRef.current, { type: mimeTypeRef.current }))
      }
      try {
        recorder.stop()
      } catch {
        resolve(new Blob(chunksRef.current, { type: mimeTypeRef.current }))
      }
    })

    cleanupAudioContext()
    mediaRecorderRef.current = null

    if (!appointmentId || !blob || blob.size < 1024) {
      setRecordingStatus('idle')
      return false
    }

    setIsUploading(true)
    setRecordingStatus('uploading')

    try {
      const cleanMime = String(mimeTypeRef.current || 'audio/webm').split(';')[0].trim()

      const { data: urlData, error: urlErr } = await supabase.functions.invoke('care-recording', {
        body: {
          action: 'get_upload_url',
          appointmentId,
          mimeType: cleanMime
        }
      })

      if (urlErr || !urlData?.success || !urlData?.token || !urlData?.path) {
        throw new Error(urlErr?.message || urlData?.error || 'Could not obtain upload URL')
      }

      const { error: uploadErr } = await supabase.storage
        .from('care-recordings')
        .uploadToSignedUrl(urlData.path, urlData.token, blob, {
          contentType: cleanMime
        })

      if (uploadErr) throw uploadErr

      const { data: confirmData, error: confirmErr } = await supabase.functions.invoke('care-recording', {
        body: {
          action: 'confirm_recording',
          appointmentId,
          path: urlData.path,
          mimeType: cleanMime,
          durationSec: elapsedSec,
          sizeBytes: blob.size
        }
      })

      if (confirmErr || !confirmData?.success) {
        throw new Error(confirmErr?.message || confirmData?.error || 'Could not confirm recording')
      }

      setRecordingStatus('saved')
      return true
    } catch (err) {
      console.error('[CareAudioRecorder] Upload error:', err)
      setRecordingStatus('error')
      return false
    } finally {
      setIsUploading(false)
    }
  }, [appointmentId, recordingSeconds, cleanupAudioContext])

  // Safety cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop()
        } catch {}
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {})
      }
    }
  }, [])

  return {
    isRecording,
    isUploading,
    recordingStatus,
    recordingSeconds,
    stopAndUploadRecording
  }
}
