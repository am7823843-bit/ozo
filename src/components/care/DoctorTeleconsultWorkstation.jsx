import React, { useState, useEffect, useRef } from 'react'
import { 
  Mic, MicOff, Video as VideoIcon, VideoOff, MonitorUp, PhoneOff, 
  Maximize2, Minimize2, FileText, Image as ImageIcon, Eye, Download, 
  ShieldCheck, AlertCircle, Plus, Trash2, Clock, CheckCircle2, ChevronRight,
  ExternalLink, User, X, RefreshCw, Copy, Activity, Share2, GripVertical
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useWebRTC } from '../../hooks/useWebRTC'
import { useCareAudioRecorder } from '../../hooks/useCareAudioRecorder'
import { useNetworkQuality } from '../../hooks/useNetworkQuality'
import { useDoctorStore } from '../../stores/doctorStore'
import { getTodayISTDate } from '../../utils/doctorSchedule'
import toast from 'react-hot-toast'

const DOSAGE_PRESETS = [
  '1-0-1',
  '1-0-0',
  '0-0-1',
  '1-1-1',
  '0-1-0',
  '1-1-1-1',
  'SOS',
  'Once Daily',
  'Once Weekly',
  'Every 8 Hours',
  'Every 12 Hours'
]

const DURATION_PRESETS = [
  '1 Day',
  '2 Days',
  '3 Days',
  '5 Days',
  '7 Days',
  '10 Days',
  '14 Days',
  '1 Month',
  '2 Months',
  '3 Months',
  'Till Follow-up'
]

const INSTRUCTION_PRESETS = [
  'After food',
  'Before food',
  'With food',
  'At bedtime',
  'Early morning',
  'Before sleep',
  'As directed'
]

export default function DoctorTeleconsultWorkstation({ 
  appointment, 
  onClose, 
  onPrescriptionIssued 
}) {
  const { createPrescription, saveClinicalNotes, saveCallTelemetry, doctor } = useDoctorStore()
  const { isOnline, isLowNetwork, effectiveType } = useNetworkQuality()

  const [activeSideTab, setActiveSideTab] = useState('records') // 'records' | 'rx' | 'notes'
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [selectedImagePreview, setSelectedImagePreview] = useState(null)
  const [selectedPdfPreview, setSelectedPdfPreview] = useState(null)
  const [showEndCallModal, setShowEndCallModal] = useState(false)

  // Prescription State (empty by default, not prefilled)
  const [diagnosis, setDiagnosis] = useState(
    appointment?.symptoms || appointment?.symptoms_description 
      ? `Evaluation for: ${appointment.symptoms || appointment.symptoms_description}` 
      : ''
  )
  const [vitals, setVitals] = useState({ bp: '', pulse: '', temp: '', spo2: '', weight: '' })
  const [investigationsInput, setInvestigationsInput] = useState('')
  const [generalAdvice, setGeneralAdvice] = useState('')
  const [followUpDate, setFollowUpDate] = useState('')
  const [medicines, setMedicines] = useState([
    { name: '', dosage: '', duration: '', instructions: '', customDosage: '', customDuration: '', customInstructions: '' }
  ])
  const [isSubmittingRx, setIsSubmittingRx] = useState(false)
  const [rxIssuedSuccess, setRxIssuedSuccess] = useState(false)

  // Clinical Notes State (preloaded & saved to DB)
  const [clinicalNotes, setClinicalNotes] = useState(appointment?.doctor_notes || '')
  const [isSavingNotes, setIsSavingNotes] = useState(false)
  const [notesSavedAt, setNotesSavedAt] = useState(null)

  // Video Stream Elements Ref
  const localVideoRef = useRef(null)
  const remoteVideoRef = useRef(null)
  const workstationRef = useRef(null)
  const stageContainerRef = useRef(null)

  // Draggable PiP Corner Snap State
  const [pipCorner, setPipCorner] = useState('top-right') // 'top-right' | 'top-left' | 'bottom-left' | 'bottom-right'

  const cyclePipCorner = (e) => {
    if (e) e.stopPropagation()
    setPipCorner(prev => {
      if (prev === 'top-right') return 'top-left'
      if (prev === 'top-left') return 'bottom-left'
      if (prev === 'bottom-left') return 'bottom-right'
      return 'top-right'
    })
  }

  const cornerClasses = {
    'top-right': 'top-5 right-5',
    'top-left': 'top-5 left-5',
    'bottom-left': 'bottom-20 left-5',
    'bottom-right': 'bottom-20 right-5'
  }

  const roomId = appointment?.meeting_room_id || `care-room-${appointment?.appointment_number?.toLowerCase() || appointment?.id}`

  const cleanDoctorName = (doctor?.full_name || 'Practitioner').replace(/^Dr\.?\s*/i, '').trim()

  const {
    localStream,
    remoteStream,
    connectionState,
    isAudioMuted,
    isVideoDisabled,
    isScreenSharing,
    callDuration,
    formattedDuration,
    errorMessage,
    peerName,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
    reconnectCall,
    endCall
  } = useWebRTC({
    roomId,
    isInitiator: true, // Doctor creates the SDP offer
    userName: `Dr. ${cleanDoctorName}`
  })

  const {
    isRecording,
    isUploading: isSavingRecording,
    recordingStatus,
    recordingError,
    stopAndUploadRecording,
    retryUploadRecording
  } = useCareAudioRecorder({
    appointmentId: appointment?.id,
    localStream,
    remoteStream,
    isConnected: connectionState === 'connected',
    connectionState
  })

  useEffect(() => {
    if (!appointment?.id) return
    if (connectionState === 'connected') {
      saveCallTelemetry(appointment.id, 'connected')
    } else if (connectionState === 'ended') {
      saveCallTelemetry(appointment.id, 'ended', callDuration)
    }
  }, [connectionState, appointment?.id])

  const handleSaveNotes = async () => {
    if (!appointment?.id) return
    setIsSavingNotes(true)
    const ok = await saveClinicalNotes(appointment.id, clinicalNotes)
    setIsSavingNotes(false)
    if (ok) {
      setNotesSavedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }))
      toast.success('Clinical notes saved to patient record')
    }
  }

  const handleConcludeAndArchive = async () => {
    setShowEndCallModal(false)
    if (clinicalNotes.trim() && clinicalNotes !== (appointment?.doctor_notes || '')) {
      saveClinicalNotes(appointment.id, clinicalNotes)
    }
    if (isRecording || recordingStatus === 'recording') {
      const saved = await stopAndUploadRecording()
      if (saved) {
        toast.success('Consultation audio archived securely in OzoSarthi Vault')
      }
    }
    await saveCallTelemetry(appointment.id, 'ended', callDuration)
    endCall()
    onClose()
  }

  const copyRoomId = () => {
    navigator.clipboard.writeText(roomId)
    toast.success('Room ID copied to clipboard!')
  }

  const copyPatientLink = () => {
    const link = `${window.location.origin}/care/room/${appointment.id}`
    navigator.clipboard.writeText(link)
    toast.success('Direct patient video room link copied!')
  }

  // Attach local stream to video tag
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream
    }
  }, [localStream])

  // Attach remote stream to video tag
  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream
    }
  }, [remoteStream])

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      workstationRef.current?.requestFullscreen?.()
      setIsFullscreen(true)
    } else {
      document.exitFullscreen?.()
      setIsFullscreen(false)
    }
  }

  // Prescription Helper
  const handleAddMedicine = () => {
    setMedicines([
      ...medicines, 
      { name: '', dosage: '', duration: '', instructions: '', customDosage: '', customDuration: '', customInstructions: '' }
    ])
  }

  const handleUpdateMedicine = (index, field, value) => {
    const updated = [...medicines]
    updated[index][field] = value
    setMedicines(updated)
  }

  const handleRemoveMedicine = (index) => {
    if (medicines.length === 1) {
      setMedicines([{ name: '', dosage: '', duration: '', instructions: '', customDosage: '', customDuration: '', customInstructions: '' }])
      return
    }
    setMedicines(medicines.filter((_, idx) => idx !== index))
  }

  const handleIssuePrescription = async (e) => {
    e.preventDefault()
    if (!diagnosis.trim()) {
      toast.error('Please enter clinical diagnosis')
      return
    }

    const validMeds = medicines
      .filter(m => m.name && m.name.trim().length > 0)
      .map(m => ({
        name: m.name.trim(),
        dosage: m.dosage === '__custom__' ? (m.customDosage || '').trim() : (m.dosage || '').trim(),
        duration: m.duration === '__custom__' ? (m.customDuration || '').trim() : (m.duration || '').trim(),
        instructions: m.instructions === '__custom__' ? (m.customInstructions || '').trim() : (m.instructions || '').trim()
      }))

    if (validMeds.length === 0) {
      toast.error('Add at least one medicine to the prescription')
      return
    }

    setIsSubmittingRx(true)
    try {
      const cleanVitals = Object.fromEntries(
        Object.entries(vitals).filter(([, v]) => String(v || '').trim().length > 0)
      )
      const parsedInvestigations = investigationsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)

      const rxPayload = {
        diagnosis: diagnosis.trim(),
        medicines: validMeds,
        general_advice: generalAdvice.trim(),
        follow_up_date: followUpDate || null,
        vitals: Object.keys(cleanVitals).length > 0 ? cleanVitals : null,
        investigations: parsedInvestigations
      }

      const res = await createPrescription(appointment, rxPayload)
      if (res) {
        setRxIssuedSuccess(true)
        if (onPrescriptionIssued) onPrescriptionIssued(res)
      }
    } catch (err) {
      toast.error('Failed to issue prescription')
    } finally {
      setIsSubmittingRx(false)
    }
  }

  const attachments = Array.isArray(appointment?.attachments) ? appointment.attachments : []

  return (
    <div 
      ref={workstationRef}
      className="fixed inset-0 z-50 bg-slate-950 text-slate-100 flex flex-col font-sans overflow-hidden"
    >
      {/* 1. TOP STATUS BAR */}
      <header className="h-16 bg-slate-900/95 backdrop-blur-md border-b border-slate-800/80 px-4 sm:px-6 flex items-center justify-between shrink-0 shadow-sm z-30">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white font-extrabold text-sm shadow-md shadow-emerald-500/20 shrink-0">
            OPD
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-base sm:text-lg text-white truncate font-display">
                Teleconsultation: {appointment?.patient_name}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 shrink-0">
                Token #{appointment?.token_number || '1'}
              </span>
              <span className="text-xs sm:text-sm text-slate-400 font-medium px-2 py-0.5 rounded-md bg-slate-800/60 border border-slate-700/50 hidden md:inline shrink-0">
                {appointment?.patient_age ? `${appointment.patient_age} yrs, ` : ''}{appointment?.patient_gender || 'Patient'}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-xs text-slate-400 font-mono truncate">
                Room: {roomId}
              </span>
              <button
                type="button"
                onClick={copyRoomId}
                className="text-slate-400 hover:text-emerald-400 p-0.5 transition-colors cursor-pointer"
                title="Copy Room ID"
              >
                <Copy size={11} />
              </button>
            </div>
          </div>
        </div>

        {/* Call Timer & Status Indicator */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {!isOnline || isLowNetwork ? (
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-bold">
              <span>{!isOnline ? 'Offline' : `Slow Net (${effectiveType || '2g'})`}</span>
            </div>
          ) : null}
          {isRecording && (
            <div
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs font-bold"
              title="Audio is auto-recorded & compressed (~180KB/min) for clinical safety"
            >
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              <span>REC Audio</span>
            </div>
          )}
          {isSavingRecording && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-xs font-bold">
              <RefreshCw size={12} className="animate-spin" />
              <span>Saving Audio...</span>
            </div>
          )}
          {recordingError && !isSavingRecording && (
            <button
              type="button"
              onClick={retryUploadRecording}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
              title={recordingError}
            >
              <RefreshCw size={11} /> Retry Audio Save
            </button>
          )}
          {(connectionState === 'disconnected' || connectionState === 'failed') && (
            <button
              type="button"
              onClick={reconnectCall}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
              title="Retry WebRTC ICE connection"
            >
              <RefreshCw size={11} /> Reconnect
            </button>
          )}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-800/90 border border-slate-700/80 shadow-inner">
            <div className={`w-2 h-2 rounded-full shrink-0 ${
              connectionState === 'connected' 
                ? 'bg-emerald-400 animate-pulse' 
                : connectionState === 'connecting'
                ? 'bg-amber-400 animate-ping'
                : 'bg-rose-500'
            }`} />
            <span className="text-sm font-mono font-bold text-slate-200 capitalize">
              {connectionState === 'connected' ? formattedDuration : `${connectionState}...`}
            </span>
          </div>

          <button
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-slate-800/60 hover:bg-slate-800 border border-slate-700/50 text-slate-300 hover:text-white transition-all cursor-pointer"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>

          <button
            type="button"
            disabled={isSavingRecording}
            onClick={() => {
              if (connectionState === 'connected') {
                setShowEndCallModal(true)
              } else {
                handleConcludeAndArchive()
              }
            }}
            className="p-2 rounded-xl bg-slate-800/60 hover:bg-rose-500/20 hover:border-rose-500/40 border border-slate-700/50 text-slate-300 hover:text-rose-400 transition-all cursor-pointer disabled:opacity-50"
            title="Close Desk"
          >
            <X size={18} />
          </button>
        </div>
      </header>

      {/* 2. DUAL PANEL WORKSPACE BODY */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        
        {/* LEFT STAGE: WEBRTC VIDEO STAGE (65% width desktop, fixed mobile top half) */}
        <div className="h-[44vh] lg:h-auto lg:flex-1 bg-[#090d14] relative flex flex-col justify-between overflow-hidden p-3 sm:p-5 shrink-0 lg:shrink">
          
          {/* Main Remote Video (Patient) & Overlay Stage */}
          <div 
            ref={stageContainerRef}
            className="flex-1 rounded-3xl bg-slate-900/90 border border-slate-800/90 relative flex items-center justify-center shadow-2xl"
          >
            {/* Rounded clipping mask for patient video ONLY */}
            <div className="absolute inset-0 rounded-3xl overflow-hidden flex items-center justify-center">
              <video 
                ref={remoteVideoRef} 
                autoPlay 
                playsInline 
                className={`w-full h-full object-cover ${!remoteStream ? 'hidden' : ''}`}
              />
              {!remoteStream && (
                <div className="text-center p-6 sm:p-8 space-y-4 max-w-md mx-auto">
                  <div className="relative inline-flex items-center justify-center">
                    <div className="absolute inset-0 rounded-full bg-emerald-500/20 blur-xl animate-pulse" />
                    <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700/70 flex items-center justify-center text-emerald-400 relative z-10 shadow-2xl">
                      <User size={38} className="text-slate-300" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <h4 className="text-lg sm:text-xl font-bold text-white font-display">Waiting for Patient to Connect...</h4>
                    <p className="text-sm text-slate-400 leading-relaxed">
                      <span className="text-slate-200 font-semibold">{appointment.patient_name}</span> has received the teleconsult link for Token #{appointment.token_number}. Once they enter the room, live audio and video will activate automatically.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs sm:text-sm font-semibold shadow-xs">
                      <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span>Signaling Channel Active</span>
                    </div>
                    <button
                      type="button"
                      onClick={copyPatientLink}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                    >
                      <Share2 size={13} />
                      <span>Copy Patient Join Link</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Draggable & Snapable Doctor Self-Stream PiP (Never Clipped) */}
            <motion.div 
              drag
              dragConstraints={stageContainerRef}
              dragElastic={0}
              dragMomentum={false}
              whileDrag={{ scale: 1.04, zIndex: 50 }}
              className={`absolute ${cornerClasses[pipCorner] || 'top-5 right-5'} w-44 h-32 sm:w-56 sm:h-40 rounded-2xl bg-slate-950 border-2 border-slate-600/90 hover:border-emerald-500/70 shadow-2xl overflow-hidden z-30 ring-2 ring-black/80 group cursor-grab active:cursor-grabbing select-none touch-none transition-shadow`}
            >
              <video 
                ref={localVideoRef} 
                autoPlay 
                playsInline 
                muted 
                className={`w-full h-full object-cover pointer-events-none ${isVideoDisabled ? 'hidden' : ''}`}
              />
              {isVideoDisabled && (
                <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900 text-slate-400 text-sm font-bold gap-1 pointer-events-none">
                  <VideoOff size={20} className="text-slate-500" />
                  <span>Camera Off</span>
                </div>
              )}

              {/* PiP Header: Status badge & Corner Snap Controls */}
              <div className="absolute top-1.5 inset-x-2 flex items-center justify-between pointer-events-auto">
                <div className="bg-slate-900/90 backdrop-blur-md px-2 py-0.5 rounded-lg border border-white/10 text-xs font-bold text-white flex items-center gap-1.5 shadow-sm">
                  <div className={`w-1.5 h-1.5 rounded-full ${isAudioMuted ? 'bg-rose-400' : 'bg-emerald-400 animate-pulse'}`} />
                  <span>You (Dr)</span>
                </div>
                
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={cyclePipCorner}
                    className="bg-slate-900/90 hover:bg-emerald-600 text-slate-300 hover:text-white p-1 rounded-lg border border-white/10 transition-colors shadow-sm cursor-pointer"
                    title="Move to next corner (or drag anywhere)"
                  >
                    <Maximize2 size={11} />
                  </button>
                  <div className="bg-slate-900/90 text-slate-400 p-1 rounded-lg border border-white/10 opacity-70 group-hover:opacity-100 transition-opacity">
                    <GripVertical size={11} />
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Error Message Toast in stage */}
            {errorMessage && (
              <div className="absolute top-4 left-4 p-3 rounded-2xl bg-rose-950/90 border border-rose-800/90 text-rose-200 text-sm flex items-center gap-2 max-w-md z-30 shadow-xl backdrop-blur-md">
                <AlertCircle size={16} className="shrink-0 text-rose-400" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Chief Complaints Overlay Pill */}
            <div className="absolute bottom-4 left-4 bg-slate-900/90 backdrop-blur-md border border-slate-800/90 p-3.5 rounded-2xl max-w-md text-sm z-10 hidden sm:block shadow-xl">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400 uppercase tracking-wider mb-1">
                <Activity size={13} />
                <span>Patient Reported Symptoms</span>
              </div>
              <p className="text-slate-100 font-medium truncate">
                {appointment.symptoms || appointment.symptoms_description || 'General Health Examination'}
              </p>
            </div>
          </div>

          {/* Floating Dock Calling Control Bar */}
          <div className="mt-4 flex items-center justify-center shrink-0">
            <div className="px-4 py-2 rounded-3xl bg-slate-900/95 backdrop-blur-xl border border-slate-800/90 shadow-2xl shadow-black/80 flex items-center gap-2.5 sm:gap-3">
              {/* Audio Mute/Unmute */}
              <button
                onClick={toggleAudio}
                className={`w-11 h-11 rounded-2xl font-bold transition-all shadow-md flex items-center justify-center active:scale-95 cursor-pointer ${
                  isAudioMuted 
                    ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 hover:bg-rose-500/30' 
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700/60'
                }`}
                title={isAudioMuted ? 'Unmute Mic' : 'Mute Mic'}
              >
                {isAudioMuted ? <MicOff size={19} /> : <Mic size={19} />}
              </button>

              {/* Video Enable/Disable */}
              <button
                onClick={toggleVideo}
                className={`w-11 h-11 rounded-2xl font-bold transition-all shadow-md flex items-center justify-center active:scale-95 cursor-pointer ${
                  isVideoDisabled 
                    ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 hover:bg-rose-500/30' 
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700/60'
                }`}
                title={isVideoDisabled ? 'Turn Camera On' : 'Turn Camera Off'}
              >
                {isVideoDisabled ? <VideoOff size={19} /> : <VideoIcon size={19} />}
              </button>

              {/* Screen Share */}
              <button
                onClick={toggleScreenShare}
                className={`w-11 h-11 rounded-2xl font-bold transition-all shadow-md flex items-center justify-center active:scale-95 cursor-pointer ${
                  isScreenSharing 
                    ? 'bg-sky-500 text-white shadow-sky-500/30 border border-sky-400' 
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700/60'
                }`}
                title={isScreenSharing ? 'Stop Screen Share' : 'Share Screen with Patient'}
              >
                <MonitorUp size={19} />
              </button>

              <div className="h-6 w-px bg-slate-700/60 mx-0.5" />

              {/* End Consultation Button */}
              <button
                type="button"
                onClick={() => setShowEndCallModal(true)}
                className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-bold text-sm flex items-center gap-2 shadow-lg shadow-rose-950/60 active:scale-95 transition-all cursor-pointer"
              >
                <PhoneOff size={17} />
                <span>Conclude Call</span>
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT INTERACTIVE PANEL (35% width, Tabbed: Records | Rx Studio | Notes) */}
        <div className="flex-1 lg:flex-none w-full lg:w-[440px] min-h-0 bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-800 flex flex-col">
          
          {/* Sub Navigation Segmented Tabs */}
          <div className="p-2.5 bg-slate-950/70 border-b border-slate-800/80 flex gap-1.5 shrink-0">
            <button
              onClick={() => setActiveSideTab('records')}
              className={`flex-1 py-2.5 px-2.5 rounded-xl text-center font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeSideTab === 'records'
                  ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <ImageIcon size={15} />
              <span>Records ({attachments.length})</span>
            </button>

            <button
              onClick={() => setActiveSideTab('rx')}
              className={`flex-1 py-2.5 px-2.5 rounded-xl text-center font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeSideTab === 'rx'
                  ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <FileText size={15} />
              <span>Digital Rx {rxIssuedSuccess ? '✓' : ''}</span>
            </button>

            <button
              onClick={() => setActiveSideTab('notes')}
              className={`flex-1 py-2.5 px-2.5 rounded-xl text-center font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeSideTab === 'notes'
                  ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <Clock size={15} />
              <span>Doctor Notes</span>
            </button>
          </div>

          {/* TAB 1: PATIENT ATTACHED RECORDS & LAB REPORTS */}
          {activeSideTab === 'records' && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-sm">
              <div>
                <h4 className="font-bold text-white text-base">Patient Uploaded Documents</h4>
                <p className="text-slate-400 text-xs sm:text-sm mt-0.5">
                  Uploaded by {appointment.patient_name} for this appointment token.
                </p>
              </div>

              {attachments.length === 0 ? (
                <div className="py-14 px-6 text-center rounded-2xl bg-slate-950/50 border border-dashed border-slate-800/90 space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-center mx-auto text-emerald-400/80">
                    <FileText size={22} />
                  </div>
                  <div>
                    <h5 className="font-bold text-white text-sm">No Medical Records Attached</h5>
                    <p className="text-xs sm:text-sm text-slate-400 mt-1 leading-relaxed">
                      Patient did not attach external lab reports or imaging photos for this consultation.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {attachments.map((doc, idx) => {
                    const isPdf = doc.file_type?.includes('pdf') || doc.name?.endsWith('.pdf')

                    return (
                      <div 
                        key={idx}
                        className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2 hover:border-slate-700 transition-all"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center shrink-0">
                              {isPdf ? (
                                <FileText size={18} className="text-rose-500" />
                              ) : (
                                <ImageIcon size={18} className="text-emerald-400" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <span className="font-bold text-white truncate block text-sm">
                                {doc.name}
                              </span>
                              <span className="text-xs text-slate-500 font-mono">
                                {isPdf ? 'PDF Medical Document' : 'Clinical Image'}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {isPdf ? (
                              <button
                                onClick={() => setSelectedPdfPreview(doc)}
                                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1"
                              >
                                <Eye size={13} /> View
                              </button>
                            ) : (
                              <button
                                onClick={() => setSelectedImagePreview(doc)}
                                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1"
                              >
                                <Eye size={13} /> Zoom
                              </button>
                            )}
                            <a
                              href={doc.url}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1 rounded-lg text-slate-400 hover:text-white"
                              title="Open External"
                            >
                              <ExternalLink size={13} />
                            </a>
                          </div>
                        </div>

                        {/* Thumbnail image inline preview */}
                        {!isPdf && (
                          <div 
                            onClick={() => setSelectedImagePreview(doc)}
                            className="h-28 rounded-lg overflow-hidden border border-slate-800/80 cursor-pointer group relative"
                          >
                            <img 
                              src={doc.url} 
                              alt={doc.name} 
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform" 
                            />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-xs font-bold gap-1">
                              <Eye size={14} /> Click to Zoom
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: LIVE DIGITAL RX STUDIO */}
          {activeSideTab === 'rx' && (
            <form onSubmit={handleIssuePrescription} className="flex-1 overflow-y-auto p-4 space-y-4 text-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-white text-base">Live Prescription Authoring</h4>
                  <p className="text-xs sm:text-sm text-slate-400">Issue official Rx during consultation.</p>
                </div>
                {rxIssuedSuccess && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800 text-xs font-bold flex items-center gap-1">
                    <CheckCircle2 size={13} /> Issued
                  </span>
                )}
              </div>

              {/* Diagnosis Field */}
              <div>
                <label className="font-bold text-slate-200 text-sm block mb-1.5">Clinical Diagnosis *</label>
                <input 
                  type="text"
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  placeholder="e.g. Acute Pharyngitis with Viral Fever"
                  className="w-full bg-slate-800/90 border border-slate-700/90 rounded-xl px-3.5 py-2.5 text-white font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 text-sm placeholder-slate-400 transition-all shadow-inner"
                  required
                />
              </div>

              {/* Vitals Strip (Optional) */}
              <div className="grid grid-cols-5 gap-1.5">
                {[
                  { key: 'bp', label: 'BP', ph: '120/80' },
                  { key: 'pulse', label: 'Pulse', ph: '76' },
                  { key: 'temp', label: 'Temp°F', ph: '98.6' },
                  { key: 'spo2', label: 'SpO2%', ph: '99' },
                  { key: 'weight', label: 'Wt kg', ph: '68' }
                ].map((v) => (
                  <div key={v.key}>
                    <label className="text-[10px] font-bold text-slate-400 block mb-1">{v.label}</label>
                    <input
                      type="text"
                      placeholder={v.ph}
                      value={vitals[v.key]}
                      onChange={(e) => setVitals((prev) => ({ ...prev, [v.key]: e.target.value }))}
                      className="w-full bg-slate-800/80 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                ))}
              </div>

              {/* Medicines List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-200 text-sm">Prescribed Medicines *</label>
                  <button
                    type="button"
                    onClick={handleAddMedicine}
                    className="text-sm text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Plus size={14} /> Add Medicine
                  </button>
                </div>

                <div className="space-y-2.5">
                  {medicines.map((med, idx) => (
                    <div key={idx} className="p-3 rounded-2xl bg-slate-800/60 border border-slate-700/80 space-y-2.5 shadow-sm">
                      <div className="flex items-center justify-between gap-2">
                        <input 
                          type="text"
                          placeholder="Medicine Name (e.g. Paracetamol 650mg)"
                          value={med.name}
                          onChange={(e) => handleUpdateMedicine(idx, 'name', e.target.value)}
                          className="flex-1 bg-slate-900/90 border border-slate-700/90 rounded-xl px-3 py-2 text-sm text-white font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 placeholder-slate-400"
                        />
                        {medicines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMedicine(idx)}
                            className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                        {/* Dosage Dropdown */}
                        <div>
                          <label className="text-xs font-semibold text-slate-300 block mb-1">Dosage</label>
                          <select
                            value={DOSAGE_PRESETS.includes(med.dosage) ? med.dosage : (med.dosage ? '__custom__' : '')}
                            onChange={(e) => {
                              const val = e.target.value
                              if (val === '__custom__') {
                                handleUpdateMedicine(idx, 'dosage', med.customDosage || '__custom__')
                              } else {
                                handleUpdateMedicine(idx, 'dosage', val)
                              }
                            }}
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-sm text-white font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 cursor-pointer shadow-inner"
                          >
                            <option value="" className="bg-slate-900 text-slate-400">Select Dosage</option>
                            <option value="1-0-1" className="bg-slate-900 text-white">1-0-1 (Morning & Night)</option>
                            <option value="1-0-0" className="bg-slate-900 text-white">1-0-0 (Morning only)</option>
                            <option value="0-0-1" className="bg-slate-900 text-white">0-0-1 (Night only)</option>
                            <option value="1-1-1" className="bg-slate-900 text-white">1-1-1 (Thrice daily)</option>
                            <option value="0-1-0" className="bg-slate-900 text-white">0-1-0 (Afternoon only)</option>
                            <option value="1-1-1-1" className="bg-slate-900 text-white">1-1-1-1 (4 times daily)</option>
                            <option value="SOS" className="bg-slate-900 text-white">SOS (As needed)</option>
                            <option value="Once Daily" className="bg-slate-900 text-white">Once Daily</option>
                            <option value="Once Weekly" className="bg-slate-900 text-white">Once Weekly</option>
                            <option value="Every 8 Hours" className="bg-slate-900 text-white">Every 8 Hours</option>
                            <option value="Every 12 Hours" className="bg-slate-900 text-white">Every 12 Hours</option>
                            <option value="__custom__" className="bg-slate-900 text-emerald-400 font-semibold">+ Custom Dosage...</option>
                          </select>
                          {(med.dosage === '__custom__' || (med.dosage && !DOSAGE_PRESETS.includes(med.dosage))) && (
                            <input
                              type="text"
                              placeholder="Type custom dosage"
                              value={med.dosage === '__custom__' ? (med.customDosage || '') : med.dosage}
                              onChange={(e) => {
                                handleUpdateMedicine(idx, 'customDosage', e.target.value)
                                handleUpdateMedicine(idx, 'dosage', e.target.value || '__custom__')
                              }}
                              className="mt-1.5 w-full bg-slate-950 border border-emerald-500/40 rounded-lg px-2.5 py-1.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 shadow-inner"
                              autoFocus
                            />
                          )}
                        </div>

                        {/* Duration Dropdown */}
                        <div>
                          <label className="text-xs font-semibold text-slate-300 block mb-1">Duration</label>
                          <select
                            value={DURATION_PRESETS.includes(med.duration) ? med.duration : (med.duration ? '__custom__' : '')}
                            onChange={(e) => {
                              const val = e.target.value
                              if (val === '__custom__') {
                                handleUpdateMedicine(idx, 'duration', med.customDuration || '__custom__')
                              } else {
                                handleUpdateMedicine(idx, 'duration', val)
                              }
                            }}
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-sm text-white font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 cursor-pointer shadow-inner"
                          >
                            <option value="" className="bg-slate-900 text-slate-400">Select Duration</option>
                            <option value="1 Day" className="bg-slate-900 text-white">1 Day</option>
                            <option value="2 Days" className="bg-slate-900 text-white">2 Days</option>
                            <option value="3 Days" className="bg-slate-900 text-white">3 Days</option>
                            <option value="5 Days" className="bg-slate-900 text-white">5 Days</option>
                            <option value="7 Days" className="bg-slate-900 text-white">7 Days (1 Week)</option>
                            <option value="10 Days" className="bg-slate-900 text-white">10 Days</option>
                            <option value="14 Days" className="bg-slate-900 text-white">14 Days (2 Weeks)</option>
                            <option value="1 Month" className="bg-slate-900 text-white">1 Month</option>
                            <option value="2 Months" className="bg-slate-900 text-white">2 Months</option>
                            <option value="3 Months" className="bg-slate-900 text-white">3 Months</option>
                            <option value="Till Follow-up" className="bg-slate-900 text-white">Till Follow-up</option>
                            <option value="__custom__" className="bg-slate-900 text-emerald-400 font-semibold">+ Custom Duration...</option>
                          </select>
                          {(med.duration === '__custom__' || (med.duration && !DURATION_PRESETS.includes(med.duration))) && (
                            <input
                              type="text"
                              placeholder="Type custom duration"
                              value={med.duration === '__custom__' ? (med.customDuration || '') : med.duration}
                              onChange={(e) => {
                                handleUpdateMedicine(idx, 'customDuration', e.target.value)
                                handleUpdateMedicine(idx, 'duration', e.target.value || '__custom__')
                              }}
                              className="mt-1.5 w-full bg-slate-950 border border-emerald-500/40 rounded-lg px-2.5 py-1.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 shadow-inner"
                              autoFocus
                            />
                          )}
                        </div>

                        {/* Instructions Dropdown */}
                        <div>
                          <label className="text-xs font-semibold text-slate-300 block mb-1">Instructions</label>
                          <select
                            value={INSTRUCTION_PRESETS.includes(med.instructions) ? med.instructions : (med.instructions ? '__custom__' : '')}
                            onChange={(e) => {
                              const val = e.target.value
                              if (val === '__custom__') {
                                handleUpdateMedicine(idx, 'instructions', med.customInstructions || '__custom__')
                              } else {
                                handleUpdateMedicine(idx, 'instructions', val)
                              }
                            }}
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-sm text-white font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 cursor-pointer shadow-inner"
                          >
                            <option value="" className="bg-slate-900 text-slate-400">Select Instructions</option>
                            <option value="After food" className="bg-slate-900 text-white">After food</option>
                            <option value="Before food" className="bg-slate-900 text-white">Before food (Empty stomach)</option>
                            <option value="With food" className="bg-slate-900 text-white">With food</option>
                            <option value="At bedtime" className="bg-slate-900 text-white">At bedtime</option>
                            <option value="Early morning" className="bg-slate-900 text-white">Early morning</option>
                            <option value="Before sleep" className="bg-slate-900 text-white">Before sleep</option>
                            <option value="As directed" className="bg-slate-900 text-white">As directed by doctor</option>
                            <option value="__custom__" className="bg-slate-900 text-emerald-400 font-semibold">+ Custom Instruction...</option>
                          </select>
                          {(med.instructions === '__custom__' || (med.instructions && !INSTRUCTION_PRESETS.includes(med.instructions))) && (
                            <input
                              type="text"
                              placeholder="Type instructions"
                              value={med.instructions === '__custom__' ? (med.customInstructions || '') : med.instructions}
                              onChange={(e) => {
                                handleUpdateMedicine(idx, 'customInstructions', e.target.value)
                                handleUpdateMedicine(idx, 'instructions', e.target.value || '__custom__')
                              }}
                              className="mt-1.5 w-full bg-slate-950 border border-emerald-500/40 rounded-lg px-2.5 py-1.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-500 shadow-inner"
                              autoFocus
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* General Advice */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="font-bold text-slate-200 text-sm">Dietary & General Advice</label>
                  <span className="text-xs text-slate-400">Optional</span>
                </div>
                <textarea 
                  rows={2}
                  value={generalAdvice}
                  onChange={(e) => setGeneralAdvice(e.target.value)}
                  placeholder="e.g. Drink warm water, avoid oily food, complete antibiotic course..."
                  className="w-full bg-slate-800/90 border border-slate-700/90 rounded-xl p-3 text-white font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 text-sm placeholder-slate-400 leading-relaxed shadow-inner"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[
                    'Drink warm water & stay hydrated',
                    'Avoid cold, oily & spicy foods',
                    'Complete the full medicine course',
                    'Adequate bed rest for 2-3 days',
                    'Light, easily digestible meals'
                  ].map((tip) => (
                    <button
                      key={tip}
                      type="button"
                      onClick={() => {
                        setGeneralAdvice(prev => prev ? (prev.includes(tip) ? prev : `${prev}. ${tip}`) : tip)
                      }}
                      className="text-xs px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-emerald-400 border border-slate-700/60 transition-all cursor-pointer"
                    >
                      + {tip}
                    </button>
                  ))}
                </div>
              </div>

              {/* Lab Investigations & Follow-Up */}
              <div>
                <label className="font-bold text-slate-200 text-sm block mb-1.5">Lab Tests / Investigations Advised (comma separated)</label>
                <input
                  type="text"
                  value={investigationsInput}
                  onChange={(e) => setInvestigationsInput(e.target.value)}
                  placeholder="e.g. CBC, CRP, Urine R/M, Chest X-Ray"
                  className="w-full bg-slate-800/90 border border-slate-700/90 rounded-xl px-3.5 py-2 text-white font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 text-sm placeholder-slate-400"
                />
              </div>

              {/* Follow Up Date */}
              <div>
                <label className="font-bold text-slate-200 text-sm block mb-1.5">Recommended Follow-up (Optional)</label>
                <input 
                  type="date"
                  min={getTodayISTDate()}
                  value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                  className="w-full bg-slate-800/90 border border-slate-700/90 rounded-xl px-3.5 py-2.5 text-white font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 text-sm cursor-pointer shadow-inner"
                />
              </div>

              {/* Submit Rx Button */}
              <button
                type="submit"
                disabled={isSubmittingRx}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/60 active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
              >
                {isSubmittingRx ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Signing & Sending Digital Rx...</span>
                  </>
                ) : (
                  <>
                    <FileText size={16} />
                    <span>Generate & Send Digital Rx</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* TAB 3: CLINICAL NOTES */}
          {activeSideTab === 'notes' && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-white text-base">Private Clinical Notes</h4>
                  <p className="text-xs sm:text-sm text-slate-400">Saved securely on this appointment (doctor-only).</p>
                </div>
                {notesSavedAt && (
                  <span className="text-xs text-emerald-400 font-semibold">Saved {notesSavedAt}</span>
                )}
              </div>

              <textarea 
                rows={10}
                value={clinicalNotes}
                onChange={(e) => setClinicalNotes(e.target.value)}
                placeholder="Note blood pressure readings, temperature observations, allergies, or chronic conditions here..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white focus:outline-none focus:ring-1 focus:ring-emerald-500 text-sm leading-relaxed"
              />

              <button
                type="button"
                disabled={isSavingNotes}
                onClick={handleSaveNotes}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-sm cursor-pointer transition-colors"
              >
                {isSavingNotes ? 'Saving Notes...' : 'Save Clinical Notes'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 3. LIGHTBOX IMAGE PREVIEW MODAL */}
      {selectedImagePreview && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="relative max-w-4xl w-full max-h-[90vh] flex flex-col items-center">
            <button
              onClick={() => setSelectedImagePreview(null)}
              className="absolute -top-10 right-0 p-2 text-white hover:text-slate-300"
            >
              <X size={24} />
            </button>
            <img 
              src={selectedImagePreview.url} 
              alt={selectedImagePreview.name} 
              className="max-h-[80vh] w-auto rounded-xl object-contain shadow-2xl border border-slate-800"
            />
            <div className="mt-3 flex items-center gap-3 text-xs text-white">
              <span className="font-semibold">{selectedImagePreview.name}</span>
              <a 
                href={selectedImagePreview.url} 
                target="_blank" 
                rel="noreferrer"
                download
                className="px-3 py-1 rounded-lg bg-emerald-600 text-white flex items-center gap-1.5"
              >
                <Download size={12} /> Download
              </a>
            </div>
          </div>
        </div>
      )}

      {/* 4. PDF DOCUMENT EMBED MODAL */}
      {selectedPdfPreview && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="relative max-w-4xl w-full h-[85vh] bg-slate-900 rounded-2xl border border-slate-800 flex flex-col overflow-hidden">
            <div className="h-12 bg-slate-950 border-b border-slate-800 px-4 flex items-center justify-between">
              <span className="font-bold text-sm text-white flex items-center gap-2">
                <FileText size={16} className="text-rose-500" />
                {selectedPdfPreview.name}
              </span>
              <div className="flex items-center gap-2">
                <a 
                  href={selectedPdfPreview.url} 
                  target="_blank" 
                  rel="noreferrer"
                  className="px-3 py-1 rounded-lg bg-slate-800 text-xs text-slate-300 hover:text-white flex items-center gap-1"
                >
                  <ExternalLink size={12} /> Open in New Tab
                </a>
                <button
                  onClick={() => setSelectedPdfPreview(null)}
                  className="p-1.5 text-slate-400 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <iframe 
              src={selectedPdfPreview.url} 
              title={selectedPdfPreview.name}
              className="flex-1 w-full bg-slate-950"
            />
          </div>
        </div>
      )}

      {/* 5. CONCLUDE CALL CONFIRMATION MODAL */}
      <AnimatePresence>
        {showEndCallModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 14 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="relative max-w-md w-full bg-slate-900/95 border border-slate-800 rounded-3xl p-6 sm:p-7 shadow-2xl shadow-rose-950/50 overflow-hidden"
            >
              {/* Decorative radial glows */}
              <div className="absolute -top-14 -right-14 w-36 h-36 bg-rose-500/15 rounded-full blur-2xl pointer-events-none" />
              <div className="absolute -bottom-14 -left-14 w-36 h-36 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />

              <div className="relative">
                {/* Header Icon & Close button */}
                <div className="flex items-start justify-between mb-4">
                  <div className="w-13 h-13 rounded-2xl bg-gradient-to-br from-rose-500/20 to-red-600/10 border border-rose-500/30 flex items-center justify-center text-rose-400 shadow-inner">
                    <PhoneOff size={24} className="stroke-[2.2]" />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowEndCallModal(false)}
                    className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800/80 transition-colors cursor-pointer"
                    title="Dismiss"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Title & Prompt */}
                <h3 className="text-xl font-bold text-white font-display mb-1.5">
                  Conclude Video Consultation?
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed mb-4">
                  Are you sure you want to conclude this video consultation with{' '}
                  <span className="font-semibold text-white">
                    {appointment?.patient_name || 'the patient'}
                  </span>
                  ? This will terminate the live video session for all participants.
                </p>

                {/* Session Snapshot Card */}
                <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/90 mb-4 space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-400">Consultation Duration:</span>
                    <span className="font-mono font-bold text-emerald-400">
                      {connectionState === 'connected' ? formattedDuration : 'Active Session'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-400">Prescription Status:</span>
                    {rxIssuedSuccess ? (
                      <span className="font-semibold text-emerald-400 flex items-center gap-1 text-xs sm:text-sm">
                        <CheckCircle2 size={14} /> Digital Rx Issued
                      </span>
                    ) : (
                      <span className="text-amber-400 font-medium text-xs sm:text-sm flex items-center gap-1">
                        <AlertCircle size={14} /> Not yet issued
                      </span>
                    )}
                  </div>
                </div>

                {!rxIssuedSuccess && (
                  <div className="text-xs sm:text-sm text-amber-200/90 mb-5 flex items-start gap-2 bg-amber-500/10 border border-amber-500/20 p-3 rounded-xl leading-relaxed">
                    <AlertCircle size={15} className="shrink-0 mt-0.5 text-amber-400" />
                    <span>
                      You have not generated a prescription yet. You can keep the call open to write and send digital Rx in the right panel.
                    </span>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowEndCallModal(false)}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-semibold text-sm border border-slate-700/60 transition-all cursor-pointer text-center"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSavingRecording}
                    onClick={handleConcludeAndArchive}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-rose-950/60 active:scale-95 transition-all cursor-pointer disabled:opacity-60"
                  >
                    <PhoneOff size={15} />
                    <span>{isSavingRecording ? 'Saving Audio...' : 'Conclude Call'}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
