import React, { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom'
import { 
  ArrowLeft, 
  Calendar, 
  Clock, 
  User, 
  Phone, 
  Building2, 
  Video, 
  CheckCircle2, 
  ShieldCheck, 
  AlertCircle, 
  MapPin, 
  Star, 
  Sparkles,
  ChevronRight,
  Info,
  UploadCloud,
  FileText,
  Image as ImageIcon,
  Trash2,
  Lock,
  Check,
  ExternalLink,
  Eye,
  CreditCard,
  Wallet
} from 'lucide-react'
import { useCareStore } from '../../stores/careStore'
import SEO from '../../components/SEO'
import { useAuthStore } from '../../stores/authStore'
import { useLocationStore } from '../../stores/locationStore'
import { supabase } from '../../lib/supabase'
import { loadCashfreeSdk, preconnectCashfree } from '../../utils/loadCashfree'
import { loadRazorpaySdk, preconnectRazorpay } from '../../utils/loadRazorpay'
import {
  buildSessionsForDoctor,
  getWeekdayShortForDate,
  isDateAvailableForDoctor,
  isSessionEndedToday
} from '../../utils/doctorSchedule'
import {
  DEFAULT_CLINIC_PRO_FEATURES,
  isInClinicAllowedForDoctor,
  shouldShowPublicClinicAddress
} from '../../utils/receptionSubscription'
import { canJoinAppointmentVideo } from '../../utils/careAppointmentUtils'
import toast from 'react-hot-toast'

const RazorpayMark = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M14.5 2L3.5 14.8h5.6L18.5 2h-4z" fill="#3395FF" />
    <path d="M13.6 10.5L9.4 22h5l3.6-11.5h-4.4z" fill="#072654" />
  </svg>
)

const RazorpayPill = ({ compact = false }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-md bg-white text-[#072654] border border-gray-200/90 shadow-xs shrink-0 ${
      compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
    }`}
  >
    <RazorpayMark className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
    <span className="font-black italic tracking-tight leading-none">Razorpay</span>
  </span>
)

export default function BookAppointment() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const initialMode = searchParams.get('mode')
  const { user, profile } = useAuthStore()
  const { addressDetails, nearestCity } = useLocationStore()
  const activeCityName = addressDetails?.city || nearestCity?.name || 'Aurangabad'
  const { 
    getDoctorById, 
    bookAppointment, 
    cancelAppointment,
    fetchSessionQueueStats, 
    fetchCarePaymentConfig,
    uploadCareDocument, 
    themeConfig, 
    applyThemeVariables 
  } = useCareStore()

  const [doctor, setDoctor] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [currentStep, setCurrentStep] = useState(1)

  // Booking Form State
  const [consultationType, setConsultationType] = useState(
    initialMode === 'video' || initialMode === 'teleconsult' ? 'teleconsult' : 'clinic_visit'
  ) // 'clinic_visit' | 'teleconsult'
  
  // Date calculation
  const today = new Date().toISOString().split('T')[0]
  const tomorrowDate = new Date(Date.now() + 86400000).toISOString().split('T')[0]
  const dayAfterDate = new Date(Date.now() + 172800000).toISOString().split('T')[0]

  const [selectedDate, setSelectedDate] = useState(today)
  const [selectedSlot, setSelectedSlot] = useState('')
  const [patientName, setPatientName] = useState(profile?.full_name || user?.user_metadata?.full_name || '')
  const [patientAge, setPatientAge] = useState('')
  const [patientGender, setPatientGender] = useState('Male')
  const [patientPhone, setPatientPhone] = useState(profile?.phone || user?.phone || user?.user_metadata?.phone || '')
  const [symptoms, setSymptoms] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [checkoutStage, setCheckoutStage] = useState('')
  const [confirmedBooking, setConfirmedBooking] = useState(null)
  const edgeWarmupSentRef = useRef(false)

  // Payment Gateway Config & Selection (independent OzoSarthi care_payment_config)
  const [paymentConfig, setPaymentConfig] = useState({
    online_payment_enabled: false,
    cashfree_enabled: false,
    razorpay_enabled: false,
    pay_at_clinic_enabled: true,
    teleconsult_prepaid_only: true,
    clinic_pro_features: DEFAULT_CLINIC_PRO_FEATURES
  })
  const [paymentChoice, setPaymentChoice] = useState('pay_at_clinic') // 'online' | 'pay_at_clinic'

  // Live Queue Stats State
  const [queueStats, setQueueStats] = useState({
    morningBooked: 0,
    eveningBooked: 0,
    nextTokenNumber: 1
  })
  const [isLoadingSlots, setIsLoadingSlots] = useState(false)

  // Attachments State (Images & PDFs)
  const [attachments, setAttachments] = useState([])
  const [isUploadingFiles, setIsUploadingFiles] = useState(false)
  const fileInputRef = useRef(null)

  useEffect(() => {
    applyThemeVariables()
    const loadDoctor = async () => {
      setIsLoading(true)
      const [data, payCfg] = await Promise.all([
        getDoctorById(id),
        fetchCarePaymentConfig()
      ])
      setDoctor(data)
      setPaymentConfig(payCfg)
      if (payCfg.online_payment_enabled && (payCfg.cashfree_enabled || payCfg.razorpay_enabled)) {
        setPaymentChoice('online')
      } else {
        setPaymentChoice('pay_at_clinic')
      }
      setIsLoading(false)
    }
    if (id) loadDoctor()
  }, [id])

  // Fetch live OPD queue stats whenever doctor or selectedDate changes
  useEffect(() => {
    if (doctor?.id && selectedDate) {
      setIsLoadingSlots(true)
      fetchSessionQueueStats(doctor.id, selectedDate)
        .then((stats) => {
          setQueueStats(stats || { morningBooked: 0, eveningBooked: 0, nextTokenNumber: 1 })
        })
        .finally(() => {
          setIsLoadingSlots(false)
        })
    }
  }, [doctor?.id, selectedDate])

  const doctorSchedule = buildSessionsForDoctor(doctor, consultationType)
  const sessionsList = doctorSchedule.sessions
  const isSelectedDayOpen = !doctor || isDateAvailableForDoctor(selectedDate, doctor, consultationType)
  const selectedWeekday = getWeekdayShortForDate(selectedDate)
  const inClinicAllowed = !doctor || isInClinicAllowedForDoctor(doctor, paymentConfig?.clinic_pro_features)
  const showPreBookingAddress = doctor && shouldShowPublicClinicAddress(doctor, paymentConfig?.clinic_pro_features)

  useEffect(() => {
    if (doctor && !inClinicAllowed && consultationType === 'clinic_visit') {
      setConsultationType('teleconsult')
    }
  }, [doctor, inClinicAllowed, consultationType])

  useEffect(() => {
    if (doctor && inClinicAllowed && !doctorSchedule.videoEnabled && consultationType === 'teleconsult') {
      setConsultationType('clinic_visit')
    }
  }, [doctor, inClinicAllowed, doctorSchedule.videoEnabled, consultationType])

  const getSessionStatus = (session) => {
    let bookedCount = 0
    if (!doctorSchedule.videoSameAsClinic) {
      if (consultationType === 'teleconsult') {
        bookedCount = session.key === 'evening' ? queueStats.videoEveningBooked : queueStats.videoMorningBooked
      } else {
        bookedCount = session.key === 'evening' ? queueStats.eveningBooked : queueStats.morningBooked
      }
    } else {
      bookedCount = session.key === 'evening'
        ? (queueStats.eveningBooked + (queueStats.videoEveningBooked || 0))
        : (queueStats.morningBooked + (queueStats.videoMorningBooked || 0))
    }
    const full = session.maxTokens > 0 && bookedCount >= session.maxTokens
    const endedToday = isSessionEndedToday(session.end24, selectedDate, today)
    return {
      bookedCount,
      full,
      endedToday,
      disabled: full || endedToday
    }
  }

  useEffect(() => {
    if (!doctor) return
    const availableSessions = sessionsList.filter((s) => !getSessionStatus(s).disabled)
    const currentlySelected = sessionsList.find((s) => s.slotValue === selectedSlot)
    if (!currentlySelected || getSessionStatus(currentlySelected).disabled) {
      if (availableSessions.length > 0) {
        setSelectedSlot(availableSessions[0].slotValue)
      } else if (sessionsList.length > 0 && !currentlySelected) {
        setSelectedSlot(sessionsList[0].slotValue)
      } else if (sessionsList.length === 0) {
        setSelectedSlot('')
      }
    }
  }, [doctor, selectedDate, queueStats, consultationType])

  // Handle Multi-file Upload (Images & PDFs)
  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files || [])
    if (!files.length) return

    if (attachments.length + files.length > 5) {
      toast.error('You can upload a maximum of 5 documents/images per consultation.')
      return
    }

    setIsUploadingFiles(true)
    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`"${file.name}" exceeds the 10MB limit.`)
        continue
      }
      try {
        const uploadedDoc = await uploadCareDocument(file)
        if (uploadedDoc) {
          setAttachments(prev => [...prev, uploadedDoc])
          toast.success(`Attached "${file.name}"`)
        }
      } catch (err) {
        toast.error(`Failed to upload "${file.name}"`)
      }
    }
    setIsUploadingFiles(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleRemoveAttachment = (idxToRemove) => {
    setAttachments(prev => prev.filter((_, idx) => idx !== idxToRemove))
  }

  const onlineGateway = paymentConfig.online_payment_enabled
    ? (paymentConfig.cashfree_enabled
        ? 'cashfree'
        : paymentConfig.razorpay_enabled
        ? 'razorpay'
        : null)
    : null

  const mustPayOnlineForTeleconsult = Boolean(
    onlineGateway && consultationType === 'teleconsult' && paymentConfig.teleconsult_prepaid_only !== false
  )
  const allowPayAtClinic = !onlineGateway || (paymentConfig.pay_at_clinic_enabled !== false && !mustPayOnlineForTeleconsult)

  useEffect(() => {
    if (onlineGateway && !allowPayAtClinic && paymentChoice !== 'online') {
      setPaymentChoice('online')
    } else if (!onlineGateway && paymentChoice !== 'pay_at_clinic') {
      setPaymentChoice('pay_at_clinic')
    }
  }, [onlineGateway, allowPayAtClinic, paymentChoice])

  // Sync signed-in user's name & phone if they finish hydrating after mount
  useEffect(() => {
    const resolvedName = profile?.full_name || user?.user_metadata?.full_name || ''
    const resolvedPhone = profile?.phone || user?.phone || user?.user_metadata?.phone || ''
    if (!patientName && resolvedName) setPatientName(resolvedName)
    if (!patientPhone && resolvedPhone) setPatientPhone(resolvedPhone)
  }, [profile?.full_name, profile?.phone, user?.phone, user?.user_metadata?.full_name, user?.user_metadata?.phone])

  // Preconnect and preload the active payment gateway SDK early so Step 4 opens instantly
  useEffect(() => {
    if (!onlineGateway) return
    if (onlineGateway === 'razorpay') {
      preconnectRazorpay()
      loadRazorpaySdk().catch(() => {})
    } else if (onlineGateway === 'cashfree') {
      preconnectCashfree()
      loadCashfreeSdk().catch(() => {})
    }
  }, [onlineGateway])

  // Silently warm up care-payment Edge Function once the patient reaches Step 2+
  useEffect(() => {
    if (!onlineGateway || currentStep < 2 || edgeWarmupSentRef.current) return
    edgeWarmupSentRef.current = true
    supabase.functions.invoke('care-payment', {
      body: { action: 'warmup' }
    }).catch(() => {})
  }, [onlineGateway, currentStep])

  const extractInvokeError = async (err, data, fallback) => {
    if (data?.error) return data.error
    try {
      if (err?.context && typeof err.context.json === 'function') {
        const parsed = await err.context.json()
        if (parsed?.error) return parsed.error
      }
    } catch {}
    return err?.message || fallback
  }

  const validatePatientStep = () => {
    if (!patientName.trim()) {
      toast.error('Please enter patient full name')
      return false
    }
    const digits = patientPhone.replace(/\D/g, '')
    if (digits.length < 10) {
      toast.error('Please enter a valid 10-digit mobile number for SMS token')
      return false
    }
    return true
  }

  const validateScheduleStep = () => {
    if (!isSelectedDayOpen) {
      toast.error(`Doctor is not available on ${selectedWeekday}. Open days: ${doctorSchedule.activeDays.join(', ')}`)
      return false
    }
    const chosenSession = sessionsList.find((s) => s.slotValue === selectedSlot)
    if (!chosenSession) {
      toast.error('Please select a consultation time slot.')
      return false
    }
    const chosenStatus = getSessionStatus(chosenSession)
    if (chosenStatus.full) {
      toast.error('This OPD session is full for the selected date. Please pick another session or day.')
      return false
    }
    if (chosenStatus.endedToday) {
      toast.error('This OPD session has already ended for today. Please pick another session or tomorrow.')
      return false
    }
    return true
  }

  const handleNextStep = () => {
    if (currentStep === 1 && !validatePatientStep()) return
    if (currentStep === 2 && !validateScheduleStep()) return
    setCurrentStep((prev) => Math.min(4, prev + 1))
  }

  const handlePrevStep = () => {
    setCurrentStep((prev) => Math.max(1, prev - 1))
  }

  const handleStepSelect = (targetStep) => {
    if (targetStep === currentStep) return
    if (targetStep < currentStep) {
      setCurrentStep(targetStep)
      return
    }
    if (currentStep <= 1 && targetStep > 1 && !validatePatientStep()) return
    if (currentStep <= 2 && targetStep > 2 && !validateScheduleStep()) return
    setCurrentStep(targetStep)
  }

  const handleBooking = async (e) => {
    e.preventDefault()
    if (currentStep < 4) {
      handleNextStep()
      return
    }
    if (!validatePatientStep()) {
      setCurrentStep(1)
      return
    }
    if (!validateScheduleStep()) {
      setCurrentStep(2)
      return
    }

    const chosenSession = sessionsList.find((s) => s.slotValue === selectedSlot)

    const useOnline = (paymentChoice === 'online' || !allowPayAtClinic) && !!onlineGateway

    if (useOnline && !user) {
      toast.error('Please sign in first to pay online securely')
      navigate(`/auth?redirect=/care/book-appointment/${doctor.id}`)
      return
    }

    setIsSubmitting(true)
    setCheckoutStage(useOnline ? 'order' : 'reserving')

    const bookingPayload = {
      doctor_id: doctor.id,
      patient_user_id: user?.id || null,
      patient_name: patientName.trim(),
      patient_phone: patientPhone.trim(),
      patient_age: patientAge ? parseInt(patientAge, 10) : null,
      patient_gender: patientGender,
      consultation_type: consultationType,
      appointment_date: selectedDate,
      time_slot: selectedSlot,
      symptoms: symptoms.trim() || 'General Health Consultation',
      attachments: attachments,
      consultation_fee: consultationType === 'teleconsult'
        ? (doctor.teleconsult_fee || doctor.consultation_fee || 450)
        : (doctor.consultation_fee || 500),
      payment_method: useOnline ? onlineGateway : 'pay_at_clinic'
    }

    if (!useOnline) {
      const apt = await bookAppointment(bookingPayload)
      setIsSubmitting(false)
      setCheckoutStage('')
      if (apt) setConfirmedBooking(apt)
      return
    }

    // Online Payment Flow (single-trip slot reservation + gateway order via care-payment Edge Function)
    let createdApt = null
    try {
      const sdkPromise = onlineGateway === 'razorpay' ? loadRazorpaySdk() : loadCashfreeSdk()
      const [{ data: orderData, error: orderErr }] = await Promise.all([
        supabase.functions.invoke('care-payment', {
          body: {
            action: 'create_appointment_and_order',
            gateway: onlineGateway,
            appointmentPayload: bookingPayload
          }
        }),
        sdkPromise
      ])

      if (orderErr || !orderData?.success || !orderData?.appointment) {
        const errMsg = await extractInvokeError(orderErr, orderData, 'Could not initialize online payment')
        if (orderData?.appointment?.id) {
          await cancelAppointment(orderData.appointment.id, bookingPayload.patient_phone, { silent: true })
        }
        throw new Error(errMsg)
      }

      const apt = orderData.appointment
      createdApt = apt

      if (onlineGateway === 'cashfree') {
        if (!window.Cashfree) throw new Error('Cashfree SDK failed to load')
        setCheckoutStage('opening')

        const cfMode = orderData.cf_mode || import.meta.env.VITE_CASHFREE_MODE || 'sandbox'
        const cashfree = window.Cashfree({ mode: cfMode })
        const result = await cashfree.checkout({
          paymentSessionId: orderData.payment_session_id,
          redirectTarget: '_modal'
        })

        if (result?.error || !result?.paymentDetails) {
          await cancelAppointment(apt.id, bookingPayload.patient_phone, { silent: true })
          toast.error('Payment cancelled. Booking was not confirmed.')
          setIsSubmitting(false)
          setCheckoutStage('')
          return
        }

        setCheckoutStage('verifying')
        const { data: vData, error: vErr } = await supabase.functions.invoke('care-payment', {
          body: {
            action: 'verify_care_payment',
            appointmentId: apt.id,
            gateway: 'cashfree',
            cfOrderId: orderData.cf_order_id
          }
        })

        if (vErr || !vData?.verified) {
          const errMsg = await extractInvokeError(vErr, vData, 'Payment verification failed')
          await cancelAppointment(apt.id, bookingPayload.patient_phone, { silent: true })
          throw new Error(errMsg)
        }

        toast.success(`Payment verified & Token #${apt.token_number} confirmed!`)
        setConfirmedBooking(vData.appointment || { ...apt, payment_status: 'paid', payment_id: vData.payment_id })
        setIsSubmitting(false)
        setCheckoutStage('')
      } else if (onlineGateway === 'razorpay') {
        if (!window.Razorpay) throw new Error('Razorpay SDK failed to load')
        setCheckoutStage('opening')

        const rzp = new window.Razorpay({
          key: orderData.key_id,
          amount: Math.round(orderData.amount * 100),
          currency: 'INR',
          name: 'OzoSarthi',
          description: `Consultation with ${doctor.full_name}`,
          order_id: orderData.razorpay_order_id,
          prefill: {
            name: patientName.trim(),
            contact: patientPhone.trim(),
            email: user?.email || ''
          },
          theme: { color: themeConfig?.primary || '#059669' },
          handler: async (resp) => {
            setCheckoutStage('verifying')
            try {
              const { data: vData, error: vErr } = await supabase.functions.invoke('care-payment', {
                body: {
                  action: 'verify_care_payment',
                  appointmentId: apt.id,
                  gateway: 'razorpay',
                  razorpayOrderId: resp.razorpay_order_id,
                  razorpayPaymentId: resp.razorpay_payment_id,
                  razorpaySignature: resp.razorpay_signature
                }
              })
              if (vErr || !vData?.verified) {
                const errMsg = await extractInvokeError(vErr, vData, 'Payment verification failed')
                await cancelAppointment(apt.id, bookingPayload.patient_phone, { silent: true })
                toast.error(errMsg)
                setIsSubmitting(false)
                setCheckoutStage('')
                return
              }
              toast.success(`Payment verified & Token #${apt.token_number} confirmed!`)
              setConfirmedBooking(vData.appointment || { ...apt, payment_status: 'paid', payment_id: vData.payment_id })
            } catch (err) {
              await cancelAppointment(apt.id, bookingPayload.patient_phone, { silent: true })
              toast.error(err.message || 'Verification failed')
            } finally {
              setIsSubmitting(false)
              setCheckoutStage('')
            }
          },
          modal: {
            ondismiss: async () => {
              await cancelAppointment(apt.id, bookingPayload.patient_phone, { silent: true })
              toast.error('Payment cancelled. Slot released.')
              setIsSubmitting(false)
              setCheckoutStage('')
            }
          }
        })
        rzp.open()
      }
    } catch (err) {
      if (createdApt?.id) {
        await cancelAppointment(createdApt.id, bookingPayload.patient_phone, { silent: true })
      }
      toast.error(err.message || 'Online payment failed')
      setIsSubmitting(false)
      setCheckoutStage('')
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50/50 dark:bg-[#0c1015] flex items-center justify-center font-sans">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-sm font-display font-medium text-slate-500">Preparing Booking Desk...</p>
        </div>
      </div>
    )
  }

  if (!doctor) {
    return (
      <div className="min-h-screen bg-gray-50/50 dark:bg-[#0c1015] flex flex-col items-center justify-center p-6 text-center font-sans">
        <AlertCircle className="w-12 h-12 text-rose-500 mb-3" />
        <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">Doctor Not Found</h2>
        <p className="text-sm text-slate-500 mt-1 max-w-sm">The doctor profile you are trying to book with is currently unavailable.</p>
        <Link 
          to="/care"
          className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-display font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to OzoSarthi
        </Link>
      </div>
    )
  }

  const doctorDisplayName = doctor.full_name?.startsWith('Dr.') 
    ? doctor.full_name 
    : `Dr. ${doctor.full_name}`

  const avatarSrc = doctor.profile_image || doctor.avatar_url
  const initials = doctor.full_name
    ? doctor.full_name.replace(/^(Dr\.|Doctor)\s+/i, '').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()
    : 'DR'

  const feeAmount = consultationType === 'teleconsult'
    ? (doctor.teleconsult_fee || doctor.consultation_fee || 450)
    : (doctor.consultation_fee || 500)

  return (
    <div className="min-h-screen bg-gray-50/50 dark:bg-[#0c1015] text-slate-900 dark:text-white pb-20 font-sans text-left">
      <SEO
        title={`Book OPD Token with ${doctorDisplayName} | OzoSarthi`}
        description={`Confirm your OPD or video consultation token with ${doctorDisplayName} on OzoSarthi.`}
        robots="noindex, nofollow"
        siteName="OzoSarthi"
      />
      {/* Top Header */}
      <div className="sticky top-0 z-30 bg-white/85 dark:bg-[#0c1015]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-white/10">
        <div className="max-w-6xl mx-auto px-3 xs:px-4 h-14 sm:h-16 flex items-center justify-between gap-2">
          <button 
            onClick={() => navigate(`/care/doctor/${doctor.id}`)} 
            className="flex items-center gap-1.5 xs:gap-2 text-xs xs:text-sm font-display font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" /> <span>Back to Profile</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 xs:px-3 py-1 rounded-full text-[10px] xs:text-xs font-display font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xs:inline">100% Confirmed Token</span>
              <span className="xs:hidden">Confirmed</span>
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-3 xs:px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
        {/* Title & Step Header */}
        <div className="mb-6 sm:mb-8">
          <div className="flex items-center gap-2 text-[10px] xs:text-xs font-display font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider mb-1">
            <span>Appointment Booking</span>
            <span>•</span>
            <span>Step 1 of 1</span>
          </div>
          <h1 className="text-xl xs:text-2xl sm:text-3xl font-display font-black text-slate-900 dark:text-white tracking-tight">
            Confirm Your Consultation Token
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {onlineGateway
              ? 'Pay securely online via UPI/Cards or pay directly at the clinic counter.'
              : 'Zero booking advance required. Pay your doctor directly at the clinic counter.'}
          </p>
        </div>

        {/* 2-Column Responsive Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          
          {/* LEFT: DOCTOR SUMMARY & FEE BREAKDOWN (5 cols) */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
            {/* Doctor Card Recap */}
            <div className="bg-white dark:bg-[#141416] rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-gray-200/80 dark:border-white/[0.07] shadow-sm space-y-4 sm:space-y-5">
              <div className="flex items-center gap-4 pb-4 border-b border-slate-100 dark:border-white/5">
                <div className="w-16 h-16 rounded-2xl overflow-hidden border-2 border-emerald-500/30 p-0.5 bg-gradient-to-br from-emerald-500/10 to-teal-500/10 shrink-0">
                  {avatarSrc ? (
                    <img 
                      src={avatarSrc} 
                      alt={doctor.full_name} 
                      className="w-full h-full object-cover rounded-[0.8rem]"
                      onError={(e) => {
                        e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(doctor.full_name)}&background=059669&color=fff&size=150`
                      }}
                    />
                  ) : (
                    <div className="w-full h-full rounded-[0.8rem] bg-gradient-to-br from-emerald-600 to-teal-700 flex items-center justify-center text-white font-display font-black text-xl">
                      {initials}
                    </div>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-display font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      {doctor.specialty_slug?.replace(/[-_]/g, ' ')}
                    </span>
                    <span className="text-[11px] font-display font-bold text-amber-500 flex items-center gap-0.5">
                      <Star size={11} fill="currentColor" /> {doctor.rating || '4.9'}
                    </span>
                  </div>

                  <h3 className="text-base font-display font-black text-slate-900 dark:text-white truncate mt-1">
                    {doctorDisplayName}
                  </h3>
                  <p className="text-xs font-sans text-emerald-600 dark:text-emerald-400 font-semibold truncate">
                    {doctor.qualification}
                  </p>
                </div>
              </div>

              {/* Clinic & Location Details */}
              <div className="space-y-2.5 text-xs font-sans">
                <div className="flex items-start gap-2.5 text-slate-700 dark:text-slate-300">
                  <Building2 size={15} className="text-emerald-500 shrink-0 mt-0.5" />
                  <span className="font-semibold">{doctor.clinic_name}</span>
                </div>

                {inClinicAllowed ? (
                  <div className="flex items-start gap-2.5 text-slate-500 dark:text-slate-400">
                    <MapPin size={15} className="text-slate-400 shrink-0 mt-0.5" />
                    <span className="leading-snug">
                      {showPreBookingAddress
                        ? `${doctor.clinic_address}, ${doctor.city || activeCityName}`
                        : `${doctor.city || activeCityName} (Full street address unlocked after booking)`}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 text-sky-600 dark:text-sky-400">
                    <Video size={15} className="shrink-0 mt-0.5" />
                    <span className="leading-snug font-semibold">Online Video Consultation Only</span>
                  </div>
                )}

                <div className="flex items-start gap-2.5 text-slate-500 dark:text-slate-400">
                  <Clock size={15} className="text-slate-400 shrink-0 mt-0.5" />
                  <span>
                    {inClinicAllowed
                      ? `Hours: ${doctorSchedule.activeDays.join(', ')}`
                      : `Video Hours: ${doctorSchedule.activeDays.join(', ')}`}
                  </span>
                </div>
              </div>

              {/* Consultation Summary Bill */}
              <div className="pt-4 border-t border-slate-100 dark:border-white/5 space-y-2.5 text-xs">
                <span className="text-[11px] font-display font-bold text-slate-400 uppercase tracking-wider block">
                  Fee Summary
                </span>

                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Consultation ({consultationType === 'teleconsult' ? 'Video Teleconsult' : 'In-Clinic OPD'})</span>
                  <span className="font-semibold text-slate-900 dark:text-white">₹{feeAmount}</span>
                </div>

                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>OzoSarthi Token Booking Convenience</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">FREE</span>
                </div>

                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Follow-Up Consultation (within 5 days)</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">100% FREE</span>
                </div>

                <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between">
                  <span className="font-display font-bold text-slate-900 dark:text-white text-sm">
                    Total Amount Due
                  </span>
                  <div className="text-right">
                    <span className="font-display font-black text-slate-900 dark:text-white text-xl">
                      ₹{feeAmount}
                    </span>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 block font-bold leading-none">
                      {paymentChoice === 'online' && onlineGateway
                        ? (onlineGateway === 'razorpay' ? 'Online via Razorpay' : 'Online Prepayment')
                        : 'Pay at Clinic Counter'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Trust & Guarantee Box */}
              <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                <span className="font-bold flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck size={14} />{' '}
                  {paymentChoice === 'online' && onlineGateway
                    ? 'Verified Online Checkout'
                    : 'Zero Advance Policy'}
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {paymentChoice === 'online' && onlineGateway
                    ? 'Instant verified receipt & confirmed queue token. Full refund if cancelled before session starts.'
                    : 'No payment needed right now. Generate your queue token instantly and pay after your consultation.'}
                </p>
              </div>
            </div>

            {/* Intermediary Regulatory Notice */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#141416] border border-gray-200/80 dark:border-white/[0.07] text-[11px] text-slate-500 leading-normal font-sans">
              <strong className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                ⚖️ Technology Platform Notice
              </strong>
              OzoSarthi acts as a technological queue booking coordinator. Medical consultations and prescriptions are the sole professional responsibility of {doctorDisplayName}.
            </div>
          </div>

          {/* RIGHT: STEP-BY-STEP BOOKING WIZARD (7 cols) */}
          <div className="lg:col-span-7">
            <div className="bg-white dark:bg-[#141416] rounded-2xl sm:rounded-3xl p-4 sm:p-7 border border-gray-200/80 dark:border-white/[0.07] shadow-sm space-y-5">
              {/* Stepper Header */}
              <div className="space-y-3 pb-4 border-b border-gray-100 dark:border-white/5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Step {currentStep} of 4
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {currentStep === 1 && 'Patient Details'}
                    {currentStep === 2 && 'Visit Mode & Timing'}
                    {currentStep === 3 && 'Medical Reports (Optional)'}
                    {currentStep === 4 && 'Review & Payment'}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {[
                    { id: 1, label: 'Patient', icon: User },
                    { id: 2, label: 'Timing', icon: Clock },
                    { id: 3, label: 'Reports', icon: FileText },
                    { id: 4, label: 'Payment', icon: CreditCard }
                  ].map((step) => {
                    const StepIcon = step.icon
                    const isActive = currentStep === step.id
                    const isCompleted = currentStep > step.id
                    return (
                      <button
                        key={step.id}
                        type="button"
                        onClick={() => handleStepSelect(step.id)}
                        className={`flex items-center justify-center sm:justify-start gap-2 px-2.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isActive
                            ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                            : isCompleted
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25 hover:bg-emerald-500/15'
                            : 'bg-gray-50 dark:bg-white/[0.03] text-slate-500 dark:text-slate-400 border-gray-200/80 dark:border-white/10 hover:border-gray-300 dark:hover:border-white/20'
                        }`}
                      >
                        <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black shrink-0 ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : isCompleted
                            ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                            : 'bg-gray-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                        }`}>
                          {isCompleted ? <Check size={11} /> : <StepIcon size={11} />}
                        </span>
                        <span className="hidden xs:inline text-[11px] font-display font-bold truncate">
                          {step.label}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <form onSubmit={handleBooking} className="space-y-5 text-xs font-sans">

                {/* STEP 1: PATIENT INFORMATION (SIGNED-IN USER PREFILL) */}
                {currentStep === 1 && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <h2 className="text-sm font-display font-black text-slate-900 dark:text-white">
                          Patient Details for Prescription &amp; Token
                        </h2>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Confirm name, age &amp; mobile number for queue SMS updates.
                        </p>
                      </div>
                      {user && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                          <CheckCircle2 size={12} /> Signed-in account synced
                        </span>
                      )}
                    </div>

                    <div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
                        Patient Full Name *
                      </span>
                      <input
                        type="text"
                        placeholder="e.g. Ramesh Kumar"
                        value={patientName}
                        onChange={(e) => setPatientName(e.target.value)}
                        className="w-full bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                        required
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
                          Age (Years)
                        </span>
                        <input
                          type="number"
                          placeholder="Age (e.g. 32)"
                          value={patientAge}
                          onChange={(e) => setPatientAge(e.target.value)}
                          className="w-full bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                        />
                      </div>
                      <div>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
                          Gender
                        </span>
                        <select
                          value={patientGender}
                          onChange={(e) => setPatientGender(e.target.value)}
                          className="w-full bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
                        Mobile Number (Token SMS will be sent here) *
                      </span>
                      <input
                        type="tel"
                        placeholder="10-digit mobile number"
                        value={patientPhone}
                        onChange={(e) => setPatientPhone(e.target.value)}
                        className="w-full bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                        required
                      />
                    </div>

                    <div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1">
                        Chief Symptoms / Reason for Visit (Optional)
                      </span>
                      <textarea
                        rows={2}
                        placeholder="Briefly describe symptoms (e.g. skin rash, seasonal flu, joint pain since 3 days)"
                        value={symptoms}
                        onChange={(e) => setSymptoms(e.target.value)}
                        className="w-full bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 rounded-xl p-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>

                    <div className="pt-3 border-t border-gray-100 dark:border-white/5 flex justify-end">
                      <button
                        type="button"
                        onClick={handleNextStep}
                        className="w-full sm:w-auto px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-display font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                      >
                        <span>Continue to Date &amp; Timing</span>
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 2: MODE, DATE & SESSION TIMING */}
                {currentStep === 2 && (
                  <div className="space-y-5">
                    {/* Consultation Mode */}
                    <div>
                      <label className="text-xs font-display font-bold text-slate-700 dark:text-slate-300 block mb-2.5">
                        Choose Consultation Mode
                      </label>
                      <div className={`grid grid-cols-1 ${inClinicAllowed ? 'sm:grid-cols-2' : ''} gap-3`}>
                        {inClinicAllowed && (
                          <button
                            type="button"
                            onClick={() => setConsultationType('clinic_visit')}
                            className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 cursor-pointer ${
                              consultationType === 'clinic_visit'
                                ? 'border-emerald-500/60 bg-emerald-50/40 dark:bg-white/[0.04] ring-1 ring-emerald-500/30'
                                : 'border-gray-200/80 dark:border-white/10 bg-white dark:bg-[#141416] hover:border-gray-300 dark:hover:border-white/20'
                            }`}
                          >
                            <div className={`p-2 rounded-xl shrink-0 ${
                              consultationType === 'clinic_visit'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-gray-100 dark:bg-white/5 text-slate-600 dark:text-slate-400'
                            }`}>
                              <Building2 size={18} />
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-display font-black text-xs text-slate-900 dark:text-white">
                                  Clinic Visit
                                </span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                  ₹{doctor.consultation_fee || 500}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                                Meet doctor at {doctor.clinic_name || 'clinic'}.
                              </p>
                            </div>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={!doctorSchedule.videoEnabled}
                          onClick={() => doctorSchedule.videoEnabled && setConsultationType('teleconsult')}
                          className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                            !doctorSchedule.videoEnabled
                              ? 'opacity-50 cursor-not-allowed border-gray-200/80 dark:border-white/5 bg-gray-50 dark:bg-white/[0.02]'
                              : consultationType === 'teleconsult'
                              ? 'border-sky-500/60 bg-sky-50/40 dark:bg-white/[0.04] ring-1 ring-sky-500/30 cursor-pointer'
                              : 'border-gray-200/80 dark:border-white/10 bg-white dark:bg-[#141416] hover:border-gray-300 dark:hover:border-white/20 cursor-pointer'
                          }`}
                        >
                          <div className={`p-2 rounded-xl shrink-0 ${
                            consultationType === 'teleconsult'
                              ? 'bg-sky-600 text-white'
                              : 'bg-gray-100 dark:bg-white/5 text-slate-600 dark:text-slate-400'
                          }`}>
                            <Video size={18} />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-display font-black text-xs text-slate-900 dark:text-white">
                                Video Call
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400">
                                ₹{doctor.teleconsult_fee || doctor.consultation_fee || 450}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                              {doctorSchedule.videoEnabled
                                ? 'Online video consultation + digital prescription.'
                                : 'Video calls currently off by doctor.'}
                            </p>
                          </div>
                        </button>
                      </div>
                    </div>

                    {/* Consultation Date */}
                    <div className="pt-3 border-t border-gray-100 dark:border-white/5">
                      <label className="text-xs font-display font-bold text-slate-700 dark:text-slate-300 block mb-2.5">
                        Select Consultation Date
                      </label>

                      <div className="grid grid-cols-3 gap-2.5 mb-3">
                        {[
                          { val: today, label: 'Today', dateObj: new Date() },
                          { val: tomorrowDate, label: 'Tomorrow', dateObj: new Date(Date.now() + 86400000) },
                          { val: dayAfterDate, label: 'Day After', dateObj: new Date(Date.now() + 172800000) }
                        ].map((d) => (
                          <button
                            key={d.val}
                            type="button"
                            onClick={() => setSelectedDate(d.val)}
                            className={`py-2.5 px-3 rounded-xl border text-center transition-all cursor-pointer ${
                              selectedDate === d.val
                                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-transparent shadow-sm font-bold'
                                : 'border-gray-200/80 dark:border-white/10 bg-gray-50 dark:bg-white/[0.03] text-slate-600 dark:text-slate-400 hover:border-gray-300'
                            }`}
                          >
                            <span className="text-[11px] block font-display">{d.label}</span>
                            <span className="text-[10px] opacity-75">{d.dateObj.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                          </button>
                        ))}
                      </div>

                      <input
                        type="date"
                        value={selectedDate}
                        min={today}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="w-full bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                        required
                      />

                      {!isSelectedDayOpen && (
                        <div className="mt-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 font-semibold">
                          Doctor OPD is closed on <strong>{selectedWeekday}</strong>. Available days: <span className="font-bold">{doctorSchedule.activeDays.join(', ')}</span>. Please pick another date.
                        </div>
                      )}
                    </div>

                    {/* Session Slot */}
                    <div className="pt-3 border-t border-gray-100 dark:border-white/5 space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label className="text-xs font-display font-bold text-slate-700 dark:text-slate-300 block">
                          {consultationType === 'teleconsult' ? 'Select Video Call Time' : 'Select Clinic Time'}
                        </label>
                        {isLoadingSlots ? (
                          <span className="text-[10px] text-emerald-500 animate-pulse font-medium">Checking availability...</span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            Next Token: #{queueStats.nextTokenNumber}
                          </span>
                        )}
                      </div>

                      {sessionsList.length === 0 ? (
                        <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400 text-center">
                          No sessions available for this option. Try switching visit type or date.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {sessionsList.map((session) => {
                            const status = getSessionStatus(session)
                            const isSelected = selectedSlot === session.slotValue
                            const activeColor = consultationType === 'teleconsult'
                              ? 'bg-sky-600 text-white border-transparent shadow-sm ring-2 ring-sky-500/20 cursor-pointer'
                              : 'bg-teal-600 text-white border-transparent shadow-sm ring-2 ring-teal-500/20 cursor-pointer'

                            return (
                              <button
                                key={session.key}
                                type="button"
                                disabled={status.disabled}
                                onClick={() => setSelectedSlot(session.slotValue)}
                                className={`p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2 ${
                                  status.disabled
                                    ? 'opacity-50 bg-gray-100 dark:bg-white/[0.02] border-gray-200/80 dark:border-white/5 text-slate-400 cursor-not-allowed'
                                    : isSelected
                                    ? activeColor
                                    : 'border-gray-200/80 dark:border-white/10 bg-gray-50 dark:bg-white/[0.03] text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 cursor-pointer'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-display font-black">{session.title}</span>
                                  {status.endedToday ? (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-white/10 text-slate-500">
                                      Ended Today
                                    </span>
                                  ) : status.full ? (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500 text-white">
                                      Full
                                    </span>
                                  ) : isSelected ? (
                                    <span className="text-[10px] font-bold flex items-center gap-0.5 text-white/90">
                                      <Check size={11} /> Selected
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                      Open
                                    </span>
                                  )}
                                </div>

                                <div className={`text-xs font-bold flex items-center gap-1.5 ${
                                  isSelected && !status.disabled ? 'text-white/95' : 'text-slate-600 dark:text-slate-300'
                                }`}>
                                  <Clock size={13} />
                                  <span>{session.timeRange}</span>
                                </div>

                                <div className={`text-[11px] font-semibold ${
                                  isSelected && !status.disabled ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'
                                }`}>
                                  {status.bookedCount} booked
                                  {session.maxTokens > 0 ? ` • Max ${session.maxTokens}` : ' • Open'}
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-gray-100 dark:border-white/5 flex flex-col-reverse sm:flex-row items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={handlePrevStep}
                        className="w-full sm:w-auto px-5 py-3 rounded-xl border border-gray-200/80 dark:border-white/10 bg-gray-50 dark:bg-white/[0.03] text-slate-700 dark:text-slate-200 font-display font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-gray-100 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <ArrowLeft size={15} />
                        <span>Back</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleNextStep}
                        className="w-full sm:w-auto px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-display font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                      >
                        <span>Continue to Reports</span>
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 3: OPTIONAL MEDICAL REPORTS */}
                {currentStep === 3 && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <h2 className="text-sm font-display font-black text-slate-900 dark:text-white">
                          Attach Medical Reports or Photos (Optional)
                        </h2>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Upload previous prescriptions, blood reports (PDF), or symptom photos for {doctorDisplayName}.
                        </p>
                      </div>
                      <span className="text-[10px] text-slate-400">Max 5 files • Up to 10MB</span>
                    </div>

                    <input
                      type="file"
                      ref={fileInputRef}
                      multiple
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={handleFileUpload}
                      className="hidden"
                    />

                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="p-6 border-2 border-dashed border-gray-200/80 dark:border-white/10 hover:border-emerald-500 dark:hover:border-emerald-500 rounded-2xl bg-gray-50 dark:bg-white/[0.02] flex flex-col items-center justify-center text-center cursor-pointer transition-all"
                    >
                      <div className="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2.5">
                        <UploadCloud size={22} />
                      </div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Click to upload PDF reports or photos
                      </span>
                      <span className="text-[10px] text-slate-400 mt-0.5">
                        Supports PDF, JPG, PNG, WEBP (Instant Doctor Co-View)
                      </span>
                      {isUploadingFiles && (
                        <div className="mt-2.5 flex items-center gap-2 text-[11px] text-emerald-600 font-semibold">
                          <div className="w-3.5 h-3.5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                          <span>Uploading document to secure health vault...</span>
                        </div>
                      )}
                    </div>

                    {attachments.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          Attached Documents ({attachments.length}/5):
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {attachments.map((file, idx) => (
                            <div
                              key={idx}
                              className="p-2.5 rounded-xl bg-gray-50 dark:bg-white/[0.04] border border-gray-200/80 dark:border-white/10 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                                  {file.file_type?.includes('pdf') ? (
                                    <FileText size={16} className="text-rose-500" />
                                  ) : (
                                    <ImageIcon size={16} className="text-emerald-500" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block text-[11px]">
                                    {file.name}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-mono">
                                    {file.size_bytes ? `${(file.size_bytes / 1024 / 1024).toFixed(2)} MB` : 'Attached'}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <a
                                  href={file.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-white/10 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                                  title="Preview"
                                >
                                  <Eye size={14} />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveAttachment(idx)}
                                  className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-500 transition-colors"
                                  title="Remove"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-3 border-t border-gray-100 dark:border-white/5 flex flex-col-reverse sm:flex-row items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={handlePrevStep}
                        className="w-full sm:w-auto px-5 py-3 rounded-xl border border-gray-200/80 dark:border-white/10 bg-gray-50 dark:bg-white/[0.03] text-slate-700 dark:text-slate-200 font-display font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-gray-100 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <ArrowLeft size={15} />
                        <span>Back</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleNextStep}
                        className="w-full sm:w-auto px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-display font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                      >
                        <span>{attachments.length > 0 ? 'Continue to Payment' : 'Skip & Continue to Payment'}</span>
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 4: REVIEW & PAYMENT */}
                {currentStep === 4 && (
                  <div className="space-y-4">
                    {/* Compact Booking Review Strip */}
                    <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">Patient</span>
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate block">{patientName}</span>
                        <span className="text-[11px] text-slate-500">{patientPhone}</span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">Schedule</span>
                        <span className="text-xs font-bold text-slate-900 dark:text-white block">
                          {new Date(selectedDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </span>
                        <span className="text-[11px] text-slate-500 truncate block">
                          {sessionsList.find((s) => s.slotValue === selectedSlot)?.timeRange || selectedSlot}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">Mode &amp; Reports</span>
                        <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 block">
                          {consultationType === 'teleconsult' ? 'Video Call' : 'Clinic Visit'}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {attachments.length > 0 ? `${attachments.length} file(s) attached` : 'No reports attached'}
                        </span>
                      </div>
                    </div>

                    {/* Payment Method Selection */}
                    <div className="space-y-3">
                      <label className="text-xs font-display font-bold text-slate-700 dark:text-slate-300 block">
                        Select Payment Method
                      </label>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          disabled={!onlineGateway}
                          onClick={() => setPaymentChoice('online')}
                          className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                            !onlineGateway
                              ? 'opacity-50 cursor-not-allowed border-gray-200/80 dark:border-white/5 bg-gray-50 dark:bg-white/[0.02]'
                              : paymentChoice === 'online'
                              ? 'border-emerald-500/60 bg-emerald-50/40 dark:bg-white/[0.04] ring-1 ring-emerald-500/30 cursor-pointer'
                              : 'border-gray-200/80 dark:border-white/10 bg-white dark:bg-[#141416] hover:border-gray-300 dark:hover:border-white/20 cursor-pointer'
                          }`}
                        >
                          <div className={`p-2 rounded-xl shrink-0 ${
                            onlineGateway === 'razorpay'
                              ? 'bg-white border border-gray-200/90 shadow-xs'
                              : paymentChoice === 'online' && onlineGateway
                              ? 'bg-emerald-600 text-white'
                              : 'bg-gray-100 dark:bg-white/5 text-slate-500'
                          }`}>
                            {onlineGateway === 'razorpay' ? (
                              <RazorpayMark className="w-[18px] h-[18px]" />
                            ) : (
                              <CreditCard size={18} />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="font-display font-bold text-xs text-slate-900 dark:text-white">
                                Pay Online Now
                              </span>
                              {onlineGateway === 'razorpay' ? (
                                <RazorpayPill compact />
                              ) : onlineGateway ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 uppercase">
                                  {onlineGateway}
                                </span>
                              ) : null}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                              {onlineGateway
                                ? 'UPI, Cards, Netbanking • Instant verified receipt'
                                : 'OzoSarthi online payment is currently OFF'}
                            </p>
                          </div>
                        </button>

                        {allowPayAtClinic && (
                          <button
                            type="button"
                            onClick={() => setPaymentChoice('pay_at_clinic')}
                            className={`p-3.5 rounded-2xl border text-left transition-all flex items-start gap-3 cursor-pointer ${
                              paymentChoice === 'pay_at_clinic' || !onlineGateway
                                ? 'border-emerald-500/60 bg-emerald-50/40 dark:bg-white/[0.04] ring-1 ring-emerald-500/30'
                                : 'border-gray-200/80 dark:border-white/10 bg-white dark:bg-[#141416] hover:border-gray-300 dark:hover:border-white/20'
                            }`}
                          >
                            <div className={`p-2 rounded-xl shrink-0 ${
                              paymentChoice === 'pay_at_clinic' || !onlineGateway
                                ? 'bg-emerald-600 text-white'
                                : 'bg-gray-100 dark:bg-white/5 text-slate-500'
                            }`}>
                              <Wallet size={18} />
                            </div>
                            <div>
                              <span className="font-display font-bold text-xs text-slate-900 dark:text-white block">
                                Pay at Clinic / Direct
                              </span>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                Pay directly to the doctor at clinic / visit
                              </p>
                            </div>
                          </button>
                        )}
                        {!allowPayAtClinic && onlineGateway && (
                          <div className="p-3.5 rounded-2xl border border-gray-200/80 dark:border-white/10 bg-gray-50 dark:bg-white/[0.03] flex items-center gap-2.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span>
                              {mustPayOnlineForTeleconsult
                                ? 'Online prepayment is required for Video Teleconsultation bookings.'
                                : 'Admin has configured Online Prepayment only for consultations.'}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Submit + Back Row */}
                    <div className="pt-4 border-t border-gray-100 dark:border-white/5 space-y-3">
                      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5">
                        <button
                          type="button"
                          onClick={handlePrevStep}
                          disabled={isSubmitting}
                          className="px-5 py-3.5 rounded-2xl border border-gray-200/80 dark:border-white/10 bg-gray-50 dark:bg-white/[0.03] text-slate-700 dark:text-slate-200 font-display font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-gray-100 dark:hover:bg-white/10 disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          <ArrowLeft size={15} />
                          <span>Back</span>
                        </button>

                        <button
                          type="submit"
                          disabled={isSubmitting}
                          className="flex-1 py-3.5 px-6 rounded-2xl text-white font-display font-black text-sm shadow-lg transition-all transform hover:brightness-105 active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-2.5 cursor-pointer"
                          style={{
                            backgroundColor: themeConfig?.primary || '#059669',
                            boxShadow: `0 8px 20px ${themeConfig?.primary_glow || 'rgba(5, 150, 105, 0.28)'}`
                          }}
                        >
                          {isSubmitting ? (
                            <>
                              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                              <span>
                                {paymentChoice === 'online' && onlineGateway
                                  ? (checkoutStage === 'reserving'
                                      ? 'Reserving Queue Slot...'
                                      : checkoutStage === 'order'
                                      ? `Preparing ${onlineGateway === 'razorpay' ? 'Razorpay' : 'Secure'} Order...`
                                      : checkoutStage === 'verifying'
                                      ? 'Verifying Payment...'
                                      : `Opening ${onlineGateway === 'razorpay' ? 'Razorpay' : 'Checkout'}...`)
                                  : 'Generating Confirmed Token...'}
                              </span>
                            </>
                          ) : paymentChoice === 'online' && onlineGateway === 'razorpay' ? (
                            <>
                              <Lock size={15} className="opacity-90 shrink-0" />
                              <span>Pay ₹{feeAmount} &amp; Confirm Token</span>
                              <span className="hidden xs:inline-flex">
                                <RazorpayPill />
                              </span>
                              <ChevronRight size={17} className="opacity-90 shrink-0" />
                            </>
                          ) : (
                            <>
                              <span>
                                {paymentChoice === 'online' && onlineGateway
                                  ? `Pay ₹${feeAmount} & Confirm Token`
                                  : `Confirm Appointment & Get Token (₹${feeAmount})`}
                              </span>
                              <ChevronRight size={18} />
                            </>
                          )}
                        </button>
                      </div>

                      <div className="flex flex-col items-center gap-1 text-center">
                        {paymentChoice === 'online' && onlineGateway === 'razorpay' && (
                          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            <Lock size={11} className="text-emerald-600 dark:text-emerald-400" />
                            <span>256-bit SSL Encrypted • Secured by Razorpay (UPI, Cards, Netbanking)</span>
                          </p>
                        )}
                        <p className="text-[11px] text-slate-400">
                          By confirming, you agree to receive SMS queue notifications regarding your token status.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* CONFIRMED BOOKING MODAL */}
      {confirmedBooking && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#121820] rounded-3xl p-6 sm:p-8 max-w-md w-full border border-slate-200/90 dark:border-white/10 shadow-2xl text-center animate-in fade-in zoom-in-95 duration-200 font-sans">
            <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center mb-4">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <span className="px-3 py-1 rounded-full text-xs font-display font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
              Appointment Token Confirmed
            </span>

            <h3 className="text-3xl font-display font-black text-slate-900 dark:text-white mt-2">
              Token #{confirmedBooking.token_number}
            </h3>
            <p className="text-xs text-slate-500 mt-1 font-mono">
              Ref ID: {confirmedBooking.appointment_number}
            </p>

            <div className="mt-5 p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.04] text-left text-xs space-y-2 border border-slate-100 dark:border-white/5">
              <div className="flex justify-between">
                <span className="text-slate-400">Doctor:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{doctorDisplayName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Clinic:</span>
                <span className="font-semibold text-slate-700 dark:text-slate-300">{doctor.clinic_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Date & Slot:</span>
                <span className="font-semibold text-slate-700 dark:text-slate-300">{confirmedBooking.appointment_date} ({confirmedBooking.time_slot})</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Patient:</span>
                <span className="font-semibold text-slate-700 dark:text-slate-300">{confirmedBooking.patient_name}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
                <span className="text-slate-400">
                  {confirmedBooking.payment_status === 'paid' ? 'Paid Online (Verified):' : 'Fee Payable at Clinic:'}
                </span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                  ₹{confirmedBooking.consultation_fee || confirmedBooking.fee_amount}
                  {confirmedBooking.payment_status === 'paid' ? ' ✓' : ''}
                </span>
              </div>
              {confirmedBooking.payment_id && (
                <div className="flex justify-between text-[11px]">
                  <span className="text-slate-400">Payment Ref:</span>
                  <span className="font-mono font-semibold text-slate-600 dark:text-slate-300">{confirmedBooking.payment_id}</span>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-col gap-2 font-display">
              {canJoinAppointmentVideo(confirmedBooking) && (
                <button
                  onClick={() => navigate(`/care/room/${confirmedBooking.id}`)}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-sm shadow-lg flex items-center justify-center gap-2"
                >
                  <Video size={16} /> Enter Video Consultation Room Now
                </button>
              )}
              <button
                onClick={() => navigate('/care/my-appointments')}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md"
              >
                View My Appointments & Live Token
              </button>
              <button
                onClick={() => navigate('/care')}
                className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Back to OzoSarthi Home
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
