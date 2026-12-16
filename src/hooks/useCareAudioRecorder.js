import { useCallback, useEffect, useRef, useState } from 'react'
import { uploadConsultationRecording } from '../utils/careVault'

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
export function useCareAudioRecorder({
  appointmentId,
  localStream,
  remoteStream,
  isConnected,
  connectionState = 'initializing'
}) {
  const [isRecording, setIsRecording] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [recordingStatus, setRecordingStatus] = useState('idle') // 'idle' | 'recording' | 'uploading' | 'saved' | 'error'
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [recordingError, setRecordingError] = useState(null)

  const audioCtxRef = useRef(null)
  const destNodeRef = useRef(null)
  const connectedTrackIdsRef = useRef(new Set())
  const mediaRecorderRef = useRef(null)
  const chunksRef = useRef([])
  const mimeTypeRef = useRef('audio/webm')
  const startedAtRef = useRef(null)
  const timerRef = useRef(null)
  const hasUploadedRef = useRef(false)
  const lastFailedBlobRef = useRef(null)
  const lastDurationRef = useRef(0)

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
    setRecordingError(null)
    lastFailedBlobRef.current = blob
    lastDurationRef.current = elapsedSec

    try {
      const cleanMime = String(mimeTypeRef.current || 'audio/webm').split(';')[0].trim()
      await uploadConsultationRecording({
        appointmentId,
        blob,
        mimeType: cleanMime,
        durationSec: elapsedSec
      })

      lastFailedBlobRef.current = null
      setRecordingStatus('saved')
      return true
    } catch (err) {
      console.error('[CareAudioRecorder] Upload error:', err)
      setRecordingError(err?.message || 'Recording upload failed')
      setRecordingStatus('error')
      return false
    } finally {
      setIsUploading(false)
    }
  }, [appointmentId, recordingSeconds, cleanupAudioContext])

  const retryUploadRecording = useCallback(async () => {
    const blob = lastFailedBlobRef.current
    if (!blob || !appointmentId) return false
    setIsUploading(true)
    setRecordingStatus('uploading')
    setRecordingError(null)
    try {
      const cleanMime = String(mimeTypeRef.current || 'audio/webm').split(';')[0].trim()
      await uploadConsultationRecording({
        appointmentId,
        blob,
        mimeType: cleanMime,
        durationSec: lastDurationRef.current || 1
      })
      lastFailedBlobRef.current = null
      setRecordingStatus('saved')
      return true
    } catch (err) {
      setRecordingError(err?.message || 'Retry failed')
      setRecordingStatus('error')
      return false
    } finally {
      setIsUploading(false)
    }
  }, [appointmentId])

  // Auto-upload if patient ends the call or connection fails mid-session
  useEffect(() => {
    if ((connectionState === 'ended' || connectionState === 'failed') && isRecording && !hasUploadedRef.current) {
      stopAndUploadRecording()
    }
  }, [connectionState, isRecording, stopAndUploadRecording])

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
    recordingError,
    stopAndUploadRecording,
    retryUploadRecording
  }
}
