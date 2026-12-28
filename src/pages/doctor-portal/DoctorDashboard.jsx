import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Stethoscope,
  Users,
  ShieldCheck,
  FileText,
  RefreshCw,
  X,
  Sun,
  Moon,
  ArrowLeft,
  LogIn,
  Loader2,
  LayoutDashboard,
  IndianRupee,
  Sliders,
  Menu,
  ChevronRight,
  TrendingUp,
  ExternalLink,
  Home,
  LogOut,
  Clock
} from 'lucide-react'
import { useDoctorStore } from '../../stores/doctorStore'
import { useAuthStore } from '../../stores/authStore'
import { useThemeStore } from '../../stores/themeStore'
import { supabase } from '../../lib/supabase'
import DoctorTeleconsultWorkstation from '../../components/care/DoctorTeleconsultWorkstation'
import DoctorPortalBackground from './DoctorPortalBackground'
import DoctorOnboarding from './DoctorOnboarding'
import DoctorOverviewView from './views/DoctorOverviewView'
import PatientQueueView from './views/PatientQueueView'
import PrescriptionsVaultView from './views/PrescriptionsVaultView'
import DoctorEarningsView from './views/DoctorEarningsView'
import DoctorScheduleView from './views/DoctorScheduleView'
import DoctorProfileView from './views/DoctorProfileView'
import WriteRxModal from './components/WriteRxModal'
import { parseScheduleFromDoctor, serializeScheduleForDb, getTodayISTDate } from '../../utils/doctorSchedule'
import { isInClinicAllowedForDoctor } from '../../utils/receptionSubscription'
import { formatINR, roundMoney, calcCommissionSplit } from '../../utils/careFormatters'
import { isOnlinePaymentPending } from '../../utils/careAppointmentUtils'
import toast from 'react-hot-toast'

export default function DoctorDashboard() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user, signOut } = useAuthStore()
  const { theme, toggleTheme } = useThemeStore()
  const {
    doctor,
    isDoctorLoaded,
    onboardDoctor,
    fetchDoctorProfile,
    toggleDutyStatus,
    appointments,
    fetchAppointments,
    updateAppointmentStatus,
    createPrescription,
    issuedPrescriptions,
    fetchIssuedPrescriptions,
    updateDoctorProfile,
    payoutAccount,
    payoutHistory,
    payoutRequests,
    isLoadingPayouts,
    platformCommissionPct,
    minPayoutThreshold,
    payoutHoldHours,
    requireVerifiedAccount,
    fetchPayoutData,
    savePayoutAccount,
    requestDoctorPayout,
    markClinicFeeCollected,
    receptionConfig,
    subscriptionHistory,
    monthlyBookingCount,
    doctorAnalytics,
    fetchReceptionSubscriptionData,
    subscribeReceptionDesk,
    verifyCashfreeSubscriptionRedirect,
    toggleShowReceptionContact,
    isLoading,
    isSavingProfile
  } = useDoctorStore()

  const [activeTab, setActiveTab] = useState('overview') // 'overview' | 'queue' | 'history' | 'earnings' | 'profile'
  const [activeQueueFilter, setActiveQueueFilter] = useState('all')
  const [queueSearchQuery, setQueueSearchQuery] = useState('')
  const [rxSearchQuery, setRxSearchQuery] = useState('')
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [activeTeleconsultAppointment, setActiveTeleconsultAppointment] = useState(null)

  // Doctor Self-Registration Onboarding State
  const [isOnboarding, setIsOnboarding] = useState(false)
  const [onboardForm, setOnboardForm] = useState({
    full_name: '',
    specialty_slug: 'general-physician',
    qualification: '',
    experience_years: '',
    council_registration_number: '',
    council_state: 'Bihar',
    hpr_id: '',
    council_certificate_url: '',
    clinic_name: '',
    clinic_address: '',
    city: '',
    phone: '',
    email: '',
    consultation_fee: '',
    teleconsult_fee: '',
    avatar_url: '',
    schedule: parseScheduleFromDoctor(null)
  })

  // Rx Modal State
  const [selectedAppointmentForRx, setSelectedAppointmentForRx] = useState(null)
  const [editingRxRecord, setEditingRxRecord] = useState(null)
  const [rxDiagnosis, setRxDiagnosis] = useState('')
  const [rxAdvice, setRxAdvice] = useState('')
  const [rxFollowUpDate, setRxFollowUpDate] = useState('')
  const [rxVitals, setRxVitals] = useState({ bp: '', pulse: '', temp: '', spo2: '', weight: '' })
  const [rxInvestigations, setRxInvestigations] = useState([])
  const [rxMedicines, setRxMedicines] = useState([
    { name: '', dosage: '1-0-1', duration: '5 Days', instructions: 'After food' }
  ])
  const [isSubmittingRx, setIsSubmittingRx] = useState(false)

  // Profile Edit State
  const [editFee, setEditFee] = useState('')
  const [editTeleconsultFee, setEditTeleconsultFee] = useState('')
  const [editClinicName, setEditClinicName] = useState('')
  const [editClinicAddress, setEditClinicAddress] = useState('')
  const [editCity, setEditCity] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editQualification, setEditQualification] = useState('')
  const [editSpecialtySlug, setEditSpecialtySlug] = useState('general-physician')
  const [editExperienceYears, setEditExperienceYears] = useState('')
  const [editBio, setEditBio] = useState('')
  const [editLanguages, setEditLanguages] = useState(['Hindi', 'English'])
  const [editAvatarUrl, setEditAvatarUrl] = useState('')
  const [editSignatureUrl, setEditSignatureUrl] = useState('')
  const [editBlockedDates, setEditBlockedDates] = useState([])
  const [editRegNumber, setEditRegNumber] = useState('')
  const [editSchedule, setEditSchedule] = useState(() => parseScheduleFromDoctor(null))
  const [editCouncilState, setEditCouncilState] = useState('Bihar')
  const [editHprId, setEditHprId] = useState('')
  const [editCertificateUrl, setEditCertificateUrl] = useState('')
  const [editClinicNotice, setEditClinicNotice] = useState('')
  const [editClinicPhotos, setEditClinicPhotos] = useState([])
  const [editClinicLogoUrl, setEditClinicLogoUrl] = useState('')
  const [editClinicLat, setEditClinicLat] = useState('')
  const [editClinicLng, setEditClinicLng] = useState('')

  useEffect(() => {
    fetchDoctorProfile().then((doc) => {
      if (doc) {
        setEditFee(doc.consultation_fee ?? 500)
        setEditTeleconsultFee(doc.teleconsult_fee ?? doc.consultation_fee ?? 450)
        setEditClinicName(doc.clinic_name || '')
        setEditClinicAddress(doc.clinic_address || '')
        setEditCity(doc.city || '')
        setEditPhone(doc.phone || '')
        setEditQualification(doc.qualification || '')
        setEditSpecialtySlug(doc.specialty_slug || 'general-physician')
        setEditExperienceYears(doc.experience_years ?? '')
        setEditBio(doc.bio || '')
        setEditLanguages(Array.isArray(doc.languages) && doc.languages.length > 0 ? doc.languages : ['Hindi', 'English'])
        setEditAvatarUrl(doc.avatar_url || '')
        setEditSignatureUrl(doc.signature_url || '')
        setEditBlockedDates(Array.isArray(doc.blocked_dates) ? doc.blocked_dates : [])
        setEditRegNumber(doc.council_registration_number || doc.registration_number || '')
        setEditSchedule(parseScheduleFromDoctor(doc))
        setEditCouncilState(doc.council_state || 'Bihar')
        setEditHprId(doc.hpr_id || '')
        setEditCertificateUrl(doc.council_certificate_url || '')
        setEditClinicNotice(doc.clinic_notice || '')
        setEditClinicPhotos(Array.isArray(doc.clinic_photos) ? doc.clinic_photos : [])
        setEditClinicLogoUrl(doc.clinic_logo_url || '')
        setEditClinicLat(doc.clinic_lat ?? '')
        setEditClinicLng(doc.clinic_lng ?? '')
      }
    })
  }, [user?.id])

  useEffect(() => {
    if (doctor?.id) {
      fetchAppointments()
      fetchIssuedPrescriptions()
      fetchPayoutData()
      fetchReceptionSubscriptionData()

      const subCfOrder = searchParams.get('sub_cf_order')
      const subIdParam = searchParams.get('sub_id')
      if (subCfOrder || subIdParam) {
        verifyCashfreeSubscriptionRedirect(subIdParam, subCfOrder).finally(() => {
          const nextParams = new URLSearchParams(searchParams)
          nextParams.delete('sub_cf_order')
          nextParams.delete('sub_id')
          setSearchParams(nextParams, { replace: true })
          setActiveTab('profile')
        })
      }
    }
  }, [doctor?.id])

  // Real-time Postgres push + 15s polling fallback for queue
  useEffect(() => {
    if (!doctor?.id) return

    const channel = supabase
      .channel(`doctor_queue_${doctor.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'care_appointments', filter: `doctor_id=eq.${doctor.id}` },
        (payload) => {
          fetchAppointments()
          const pName = payload?.new?.patient_name
          const tok = payload?.new?.token_number
          if (pName) {
            toast.success(`New patient booked: ${pName}${tok ? ` (Token #${tok})` : ''}`, { duration: 5000 })
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'care_appointments', filter: `doctor_id=eq.${doctor.id}` },
        () => {
          fetchAppointments()
        }
      )
      .subscribe()

    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchAppointments()
      }
    }, 90000)

    return () => {
      supabase.removeChannel(channel)
      clearInterval(interval)
    }
  }, [doctor?.id])

  const { activeQueueCount, todayRevenue, totalRevenue } = useMemo(() => {
    const todayStr = getTodayISTDate()
    const commPct = Number(platformCommissionPct || 0)
    let activeCount = 0
    let todayRev = 0
    let totalRev = 0

    appointments.forEach((apt) => {
      if ((apt.status === 'booked' || apt.status === 'in_consultation') && !isOnlinePaymentPending(apt)) {
        activeCount += 1
      }
      if (apt.status === 'completed') {
        const isTele = apt.consultation_type === 'teleconsult' || apt.consultation_mode === 'teleconsult'
        const rawFee = apt.consultation_fee ?? apt.fee_amount
        const fee = rawFee != null && !Number.isNaN(Number(rawFee))
          ? Number(rawFee)
          : Number(isTele ? (doctor?.teleconsult_fee || doctor?.consultation_fee || 0) : (doctor?.consultation_fee || 0))
        const isOnlineOrder = apt.payment_status === 'paid' || apt.payment_method === 'razorpay' || apt.payment_method === 'cashfree'
        const netFee = apt.payment_status === 'paid'
          ? (apt.doctor_net_amount != null
              ? roundMoney(apt.doctor_net_amount)
              : calcCommissionSplit(fee, commPct).doctorNet)
          : isOnlineOrder
            ? calcCommissionSplit(fee, commPct).doctorNet
            : roundMoney(fee)
        totalRev = roundMoney(totalRev + netFee)
        const dateStr = (apt.appointment_date || apt.created_at || '').slice(0, 10)
        if (dateStr === todayStr) todayRev = roundMoney(todayRev + netFee)
      }
    })

    return {
      activeQueueCount: activeCount,
      todayRevenue: todayRev,
      totalRevenue: totalRev
    }
  }, [appointments, doctor, platformCommissionPct])

  const handleAddMedicineRow = () => {
    setRxMedicines([
      ...rxMedicines,
      { name: '', dosage: '1-0-1', duration: '5 Days', instructions: 'After food' }
    ])
  }

  const handleMedicineChange = (index, field, value) => {
    const updated = [...rxMedicines]
    updated[index][field] = value
    setRxMedicines(updated)
  }

  const handleRemoveMedicineRow = (index) => {
    if (rxMedicines.length === 1) return
    setRxMedicines(rxMedicines.filter((_, idx) => idx !== index))
  }

  const handleOpenRxModal = (apt) => {
    setEditingRxRecord(null)
    setSelectedAppointmentForRx(apt)
    setRxDiagnosis(apt.symptoms ? `Observation for: ${apt.symptoms}` : 'General Examination')
    setRxAdvice('Take complete rest, drink plenty of warm fluids.')
    setRxFollowUpDate('')
    setRxVitals({ bp: '', pulse: '', temp: '', spo2: '', weight: '' })
    setRxInvestigations([])
    setRxMedicines([
      { name: 'Paracetamol 650mg (Dolo 650)', dosage: '1-0-1', duration: '3 Days', instructions: 'After food' }
    ])
  }

  const handleOpenAmendRx = (rx) => {
    const apt = appointments.find((a) => a.id === rx.appointment_id) || {
      id: rx.appointment_id,
      patient_name: rx.patient_name,
      token_number: rx.care_appointments?.token_number || '-',
      symptoms: rx.care_appointments?.symptoms || ''
    }
    setEditingRxRecord(rx)
    setSelectedAppointmentForRx(apt)
    setRxDiagnosis(rx.diagnosis || '')
    setRxAdvice(rx.general_advice || '')
    setRxFollowUpDate(rx.follow_up_date || '')
    setRxVitals(rx.vitals || { bp: '', pulse: '', temp: '', spo2: '', weight: '' })
    setRxInvestigations(Array.isArray(rx.investigations) ? rx.investigations : [])
    setRxMedicines(
      Array.isArray(rx.medicines) && rx.medicines.length > 0
        ? rx.medicines.map((m) => ({
            name: m.name || '',
            dosage: m.dosage || '1-0-1',
            duration: m.duration || '5 Days',
            instructions: m.instructions || 'After food'
          }))
        : [{ name: '', dosage: '1-0-1', duration: '5 Days', instructions: 'After food' }]
    )
  }

  const handleApplyRxTemplate = (tpl) => {
    setRxDiagnosis(tpl.diagnosis)
    setRxMedicines(tpl.medicines.map((m) => ({ ...m })))
    setRxAdvice(tpl.advice)
    toast.success(`Applied "${tpl.label}" preset`)
  }

  const handleSubmitRx = async (e) => {
    e.preventDefault()
    if (!rxDiagnosis.trim()) {
      toast.error('Please enter diagnosis')
      return
    }

    const validMedicines = rxMedicines.filter(m => m.name.trim().length > 0)
    if (validMedicines.length === 0) {
      toast.error('Add at least one medicine')
      return
    }

    const cleanVitals = Object.fromEntries(
      Object.entries(rxVitals || {}).filter(([, v]) => String(v || '').trim().length > 0)
    )

    setIsSubmittingRx(true)
    const rxPayload = {
      diagnosis: rxDiagnosis.trim(),
      medicines: validMedicines,
      general_advice: rxAdvice.trim(),
      follow_up_date: rxFollowUpDate || null,
      vitals: Object.keys(cleanVitals).length > 0 ? cleanVitals : null,
      investigations: Array.isArray(rxInvestigations) ? rxInvestigations : []
    }

    const res = await createPrescription(selectedAppointmentForRx, rxPayload, editingRxRecord?.id || null)
    setIsSubmittingRx(false)

    if (res) {
      setSelectedAppointmentForRx(null)
      setEditingRxRecord(null)
      fetchAppointments()
      fetchIssuedPrescriptions()
    }
  }

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    const allowClinicNow = isInClinicAllowedForDoctor(doctor, receptionConfig?.features)
    const scheduleForSave = allowClinicNow
      ? editSchedule
      : { ...(editSchedule || parseScheduleFromDoctor(doctor)), videoSameAsClinic: false }
    const { available_days, timing_slots } = serializeScheduleForDb(scheduleForSave)
    const updatePayload = {
      consultation_fee: Math.max(0, parseInt(editFee, 10) || 0),
      teleconsult_fee: Math.max(0, parseInt(editTeleconsultFee, 10) || parseInt(editFee, 10) || 0),
      clinic_name: editClinicName,
      clinic_address: editClinicAddress,
      city: editCity.trim() || doctor?.city,
      phone: editPhone.trim() || doctor?.phone,
      bio: editBio.trim() || null,
      clinic_notice: editClinicNotice.trim() || null,
      clinic_photos: Array.isArray(editClinicPhotos) ? editClinicPhotos.slice(0, 4) : [],
      clinic_logo_url: editClinicLogoUrl.trim() || null,
      clinic_lat: editClinicLat !== '' && Number.isFinite(Number(editClinicLat)) ? Number(editClinicLat) : null,
      clinic_lng: editClinicLng !== '' && Number.isFinite(Number(editClinicLng)) ? Number(editClinicLng) : null,
      languages: Array.isArray(editLanguages) ? editLanguages : ['Hindi', 'English'],
      avatar_url: editAvatarUrl.trim() || null,
      signature_url: editSignatureUrl.trim() || null,
      blocked_dates: Array.isArray(editBlockedDates) ? editBlockedDates : [],
      available_days,
      timing_slots
    }
    if (!doctor?.is_verified) {
      updatePayload.qualification = editQualification.trim() || doctor?.qualification
      updatePayload.specialty_slug = editSpecialtySlug || doctor?.specialty_slug
      updatePayload.experience_years = Math.max(0, parseInt(editExperienceYears, 10) || 0)
      updatePayload.council_state = editCouncilState || 'Bihar'
      updatePayload.hpr_id = editHprId.trim() || null
      updatePayload.council_certificate_url = editCertificateUrl.trim() || null
      if (editRegNumber.trim()) {
        updatePayload.council_registration_number = editRegNumber.trim()
      }
    }
    await updateDoctorProfile(updatePayload)
  }

  const handleStartTeleconsult = (apt) => {
    if (isOnlinePaymentPending(apt)) {
      toast.error('Patient payment is still pending. Video call unlocks once payment is completed.')
      return
    }
    if (apt.status === 'booked') {
      updateAppointmentStatus(apt.id, 'in_consultation')
    }
    setActiveTeleconsultAppointment(apt)
  }

  const handleCompleteOnboarding = async (e) => {
    e.preventDefault()
    if (!onboardForm.full_name.trim()) {
      toast.error('Doctor full name is required')
      return
    }
    if (!onboardForm.clinic_name.trim()) {
      toast.error('Clinic or Hospital name is required')
      return
    }

    setIsOnboarding(true)
    try {
      const { schedule: onboardSchedule, ...restOnboardForm } = onboardForm
      const requirePro = receptionConfig?.features?.require_pro_for_in_clinic !== false
      const scheduleForOnboard = requirePro
        ? { ...(onboardSchedule || parseScheduleFromDoctor(null)), videoSameAsClinic: false }
        : onboardSchedule
      const { available_days, timing_slots } = serializeScheduleForDb(scheduleForOnboard)
      const normalizedName = formatDoctorName(onboardForm.full_name) || onboardForm.full_name.trim()
      const teleFee = Math.max(0, parseInt(onboardForm.teleconsult_fee, 10) || 0)
      const clinicFee = requirePro ? teleFee : Math.max(0, parseInt(onboardForm.consultation_fee, 10) || 0)
      const res = await onboardDoctor({
        ...restOnboardForm,
        full_name: normalizedName,
        experience_years: Math.max(0, parseInt(onboardForm.experience_years, 10) || 0),
        consultation_fee: clinicFee,
        teleconsult_fee: teleFee,
        rating: 5.0,
        total_patients_consulted: 0,
        available_days,
        timing_slots
      })
      if (res) {
        toast.success('Application submitted! Pending NMC verification by OzoSarthi Admin.')
      }
    } finally {
      setIsOnboarding(false)
    }
  }

  const formatDoctorName = (raw) => {
    if (!raw) return ''
    let cleaned = raw.replace(/^Dr\.?\s*/i, '').trim()
    cleaned = cleaned
      .toLowerCase()
      .split(' ')
      .filter(Boolean)
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
    return cleaned ? `Dr. ${cleaned}` : ''
  }

  useEffect(() => {
    if (user) {
      setOnboardForm(prev => ({
        ...prev,
        email: prev.email || user.email || '',
        phone: prev.phone || user.phone || ''
      }))
    }
  }, [user])

  // 1. Loading state
  if (!isDoctorLoaded || isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-[#070709] text-gray-900 dark:text-white py-12 px-4 flex flex-col items-center justify-center overflow-y-auto transition-colors duration-300 gap-6 relative">
        <DoctorPortalBackground />

        <div className="absolute top-4 right-4 z-20">
          <button
            onClick={toggleTheme}
            className="p-2.5 bg-white/90 dark:bg-[#0c0c14]/90 backdrop-blur-md border border-gray-200 dark:border-[#1e1e32] rounded-xl text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-all shadow-sm cursor-pointer"
            title="Toggle theme"
          >
            {theme === 'light' ? <Moon className="w-4 h-4 text-gray-700" /> : <Sun className="w-4 h-4 text-yellow-400" />}
          </button>
        </div>

        <div className="w-full max-w-sm mx-auto bg-white/95 dark:bg-[#0c0c14]/90 backdrop-blur-2xl border border-gray-200/80 dark:border-[#1b1b2d] rounded-[2rem] p-8 shadow-2xl transition-all duration-300 relative z-10 text-center flex flex-col items-center">
          <div className="relative w-20 h-20 mb-5 flex items-center justify-center">
            <div className="absolute inset-0 rounded-3xl border-2 border-emerald-500/20 border-t-emerald-500 border-r-teal-400 animate-spin" />
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-lg shadow-emerald-500/25">
              <Stethoscope className="w-7 h-7 animate-pulse" />
            </div>
          </div>

          <h3 className="text-lg font-black text-gray-900 dark:text-white font-display tracking-tight uppercase">
            Verifying Practitioner Credentials
          </h3>

          <div className="flex items-center justify-center gap-2 mt-2.5 text-sm text-gray-500 dark:text-gray-400 font-medium">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500 shrink-0" />
            <span>Checking clinical authorization with OzoSarthi registry...</span>
          </div>

          <div className="w-full h-1.5 bg-gray-100 dark:bg-white/5 rounded-full overflow-hidden mt-6">
            <div className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-600 rounded-full w-2/3 animate-[pulse_1.5s_ease-in-out_infinite]" />
          </div>
        </div>
      </div>
    )
  }

  // 2. Unauthenticated gate
  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-[#070709] text-gray-900 dark:text-white py-12 px-4 flex flex-col items-center justify-center overflow-y-auto transition-colors duration-300 gap-6 relative">
        <DoctorPortalBackground />

        <div className="absolute top-4 left-4 z-20">
          <Link
            to="/care"
            className="p-2.5 bg-white/90 dark:bg-[#0c0c14]/90 backdrop-blur-md border border-gray-200 dark:border-[#1e1e32] rounded-xl text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-all shadow-sm flex items-center justify-center"
            title="Back to Patient Care"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </div>

        <div className="absolute top-4 right-4 z-20">
          <button
            onClick={toggleTheme}
            className="p-2.5 bg-white/90 dark:bg-[#0c0c14]/90 backdrop-blur-md border border-gray-200 dark:border-[#1e1e32] rounded-xl text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-all shadow-sm cursor-pointer"
            title="Toggle theme"
          >
            {theme === 'light' ? <Moon className="w-4 h-4 text-gray-700" /> : <Sun className="w-4 h-4 text-yellow-400" />}
          </button>
        </div>

        <div className="w-full max-w-md mx-auto bg-white/95 dark:bg-[#0c0c14]/90 backdrop-blur-2xl border border-gray-200/80 dark:border-[#1b1b2d] rounded-[2rem] p-6 sm:p-8 md:p-10 shadow-2xl transition-all duration-300 relative z-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-500 p-3.5 mx-auto mb-4 text-white shadow-md shadow-emerald-500/20 flex items-center justify-center">
            <ShieldCheck size={28} />
          </div>
          <h2 className="text-2xl font-black text-gray-900 dark:text-white font-display tracking-tight">
            Doctor Workstation
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-2.5 leading-relaxed font-medium">
            This clinical workstation is restricted to verified medical practitioners (RMP). Sign in to manage your patient appointments and issue digital prescriptions.
          </p>

          <div className="mt-6 space-y-3">
            <button
              onClick={() => navigate('/auth?redirect=/doctor')}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-bold text-sm shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In to Doctor Account</span>
            </button>

            <button
              onClick={() => navigate('/auth?redirect=/doctor')}
              className="w-full py-3 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 text-gray-700 dark:text-gray-300 font-bold text-sm border border-gray-200 dark:border-white/10 transition-all cursor-pointer"
            >
              Register as New Practitioner
            </button>
          </div>
        </div>
      </div>
    )
  }

  // 3. Doctor self-registration / onboarding view
  if (!doctor) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-[#070709] text-gray-900 dark:text-white py-4 sm:py-6 px-3 sm:px-6 flex flex-col items-center justify-center overflow-y-auto transition-colors duration-300 relative">
        <DoctorPortalBackground />

        <div className="absolute top-4 left-4 z-20">
          <Link
            to="/care"
            className="p-2.5 bg-white/90 dark:bg-[#0c0c14]/90 backdrop-blur-md border border-gray-200 dark:border-[#1e1e32] rounded-xl text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-all shadow-sm flex items-center justify-center cursor-pointer"
            title="Back to Patient Care"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </div>

        <div className="absolute top-4 right-4 z-20">
          <button
            onClick={toggleTheme}
            className="p-2.5 bg-white/90 dark:bg-[#0c0c14]/90 backdrop-blur-md border border-gray-200 dark:border-[#1e1e32] rounded-xl text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-all shadow-sm cursor-pointer"
            title="Toggle theme"
          >
            {theme === 'light' ? <Moon className="w-4 h-4 text-gray-700" /> : <Sun className="w-4 h-4 text-yellow-400" />}
          </button>
        </div>

        <DoctorOnboarding
          user={user}
          onboardForm={onboardForm}
          setOnboardForm={setOnboardForm}
          handleCompleteOnboarding={handleCompleteOnboarding}
          isOnboarding={isOnboarding}
          formatDoctorName={formatDoctorName}
          requireProForClinic={receptionConfig?.features?.require_pro_for_in_clinic !== false}
        />
      </div>
    )
  }

  const allowClinic = isInClinicAllowedForDoctor(doctor, receptionConfig?.features)
  const displayName = doctor?.full_name?.startsWith('Dr.') ? doctor.full_name : `Dr. ${doctor?.full_name || 'Doctor'}`

  const navGroups = [
    {
      title: 'Clinical Workspace',
      items: [
        {
          id: 'overview',
          label: 'Dashboard Overview',
          icon: LayoutDashboard,
          color: 'text-emerald-600 dark:text-emerald-400',
          bgColor: 'bg-emerald-50 dark:bg-emerald-500/10',
          subtitle: allowClinic
            ? 'OPD summary, next patient & practice status'
            : 'Video queue summary, next patient & practice status'
        },
        {
          id: 'queue',
          label: 'Live Patient Queue',
          icon: Users,
          count: activeQueueCount,
          color: 'text-sky-600 dark:text-sky-400',
          bgColor: 'bg-sky-50 dark:bg-sky-500/10',
          subtitle: allowClinic
            ? 'Manage OPD tokens, video consults & write Rx'
            : 'Manage Video Call queue & write digital Rx'
        },
        {
          id: 'history',
          label: 'Prescriptions Vault',
          icon: FileText,
          count: issuedPrescriptions.length,
          color: 'text-teal-600 dark:text-teal-400',
          bgColor: 'bg-teal-50 dark:bg-teal-500/10',
          subtitle: 'All digitally signed Rx records issued to patients'
        }
      ]
    },
    {
      title: 'Earnings & Practice',
      items: [
        {
          id: 'earnings',
          label: 'Earnings & Revenue',
          icon: IndianRupee,
          color: 'text-amber-600 dark:text-amber-400',
          bgColor: 'bg-amber-50 dark:bg-amber-500/10',
          subtitle: 'Consultation revenue breakdown & transaction ledger'
        },
        {
          id: 'timings',
          label: 'Timings & Leave',
          icon: Clock,
          color: 'text-teal-600 dark:text-teal-400',
          bgColor: 'bg-teal-50 dark:bg-teal-500/10',
          subtitle: allowClinic
            ? 'Clinic OPD, Video Call timings & holidays'
            : 'Video Call timings, limits & leave dates'
        },
        {
          id: 'profile',
          label: allowClinic ? 'Clinic & Profile' : 'Profile & Clinic Pro',
          icon: Sliders,
          color: 'text-sky-600 dark:text-sky-400',
          bgColor: 'bg-sky-50 dark:bg-sky-500/10',
          subtitle: allowClinic
            ? 'Clinic details, fees, signature & credentials'
            : 'Profile details, digital sign & Clinic Pro upgrade'
        }
      ]
    }
  ]

  const allNavItems = navGroups.flatMap(g => g.items)
  const currentTabObj = allNavItems.find(item => item.id === activeTab) || allNavItems[0]

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId)
    setIsSidebarOpen(false)
  }

  return (
    <div className="h-screen w-screen bg-gray-50 dark:bg-[#0a0a0c] text-gray-900 dark:text-white flex overflow-hidden font-sans transition-colors duration-300 relative">
      {/* Mobile Sidebar Backdrop */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* LEFT ADMIN-STYLE SIDEBAR */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 sm:w-80 h-full bg-white dark:bg-[#0d0d0d] border-r border-gray-200 dark:border-white/5 shadow-xl lg:shadow-lg flex flex-col transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="p-4 border-b border-gray-200 dark:border-white/5 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white shadow-md shadow-emerald-500/20 shrink-0">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display font-black text-xl text-gray-900 dark:text-white tracking-tight">OzoSarthi</span>
                <span className="text-[11px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                  Doctor
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 font-medium truncate">
                Clinical Workstation
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsSidebarOpen(false)}
            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-white/5 text-gray-500 dark:text-gray-400 lg:hidden"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Doctor Profile & Duty Status Card */}
        <div className="p-4 border-b border-gray-200 dark:border-white/5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-black flex items-center justify-center text-base uppercase shrink-0 overflow-hidden">
              {doctor?.avatar_url ? (
                <img src={doctor.avatar_url} alt={displayName} className="w-full h-full object-cover" />
              ) : (
                (doctor?.full_name || 'D').replace(/^Dr\.?\s*/i, '').charAt(0)
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-base font-bold truncate text-gray-900 dark:text-white">{displayName}</p>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 truncate">
                {doctor?.qualification || 'RMP'}{doctor?.clinic_name ? ` • ${doctor.clinic_name}` : ''}
              </p>
            </div>
            <span className={`px-2.5 py-0.5 text-xs rounded-full font-bold shrink-0 ${
              doctor?.is_online
                ? 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400'
                : 'bg-gray-100 dark:bg-white/10 text-gray-500 dark:text-gray-400'
            }`}>
              {doctor?.is_online ? 'Online' : 'Offline'}
            </span>
          </div>

          <button
            type="button"
            onClick={toggleDutyStatus}
            className={`w-full py-2.5 px-3 rounded-xl text-sm font-bold border flex items-center justify-center gap-2 transition-all cursor-pointer ${
              doctor?.is_online
                ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20'
                : 'bg-gray-100 dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-white/10'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${doctor?.is_online ? 'bg-emerald-500 animate-ping' : 'bg-gray-400'}`} />
            {doctor?.is_online ? 'Accepting OPD & Video Patients' : 'Set Duty Status Online'}
          </button>
        </div>

        {/* Grouped Navigation */}
        <div className="flex-1 overflow-y-auto min-h-0 scrollbar-hide">
          <nav className="px-4 py-4 space-y-5">
            {navGroups.map((group) => (
              <div key={group.title} className="space-y-1.5">
                <p className="px-3 text-xs font-black tracking-widest text-gray-400 dark:text-zinc-500 uppercase">
                  {group.title}
                </p>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const isActive = activeTab === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectTab(item.id)}
                        className={`w-full group flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition-all duration-200 text-left cursor-pointer ${
                          isActive
                            ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-500/20'
                            : 'hover:bg-gray-100 dark:hover:bg-white/5 text-gray-600 dark:text-gray-400'
                        }`}
                      >
                        <div className={`p-1.5 rounded-lg transition-colors ${isActive ? 'bg-white/20' : item.bgColor}`}>
                          <item.icon className={`w-4 h-4 ${isActive ? 'text-white' : item.color}`} />
                        </div>
                        <span className="font-bold text-sm flex-1 truncate">{item.label}</span>

                        {item.count > 0 && (
                          <span className={`px-2 py-0.5 rounded-full text-xs font-black ${
                            isActive
                              ? 'bg-white text-emerald-700'
                              : 'bg-emerald-600 text-white'
                          }`}>
                            {item.count}
                          </span>
                        )}

                        <ChevronRight className={`w-3.5 h-3.5 transition-opacity ${isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`} />
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Bottom Links */}
        <div className="p-4 border-t border-gray-200 dark:border-white/5 space-y-1">
          <Link
            to="/care"
            className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-gray-600 dark:text-gray-400 transition-all text-sm font-bold"
          >
            <ExternalLink className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>OzoSarthi Patient View</span>
          </Link>
          <Link
            to="/"
            className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-gray-600 dark:text-gray-400 transition-all text-sm font-bold"
          >
            <Home className="w-4 h-4 text-gray-500" />
            <span>Back to OZO Home</span>
          </Link>
          <button
            type="button"
            onClick={async () => {
              await signOut?.()
              navigate('/care')
            }}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 transition-all text-sm font-bold cursor-pointer text-left"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT SHELL */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Bar (Matches AdminLayout) */}
        <header className="bg-white dark:bg-[#0d0d0d] shadow-sm border-b border-gray-200 dark:border-white/5 sticky top-0 z-30 transition-colors duration-300">
          <div className="px-3.5 sm:px-6 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                  className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-gray-600 dark:text-gray-300 active:scale-95 transition-all lg:hidden cursor-pointer"
                  aria-label="Open menu"
                >
                  <Menu className="w-5 h-5" />
                </button>

                <div className="min-w-0">
                  <h1 className="text-lg sm:text-xl font-black text-gray-900 dark:text-white truncate">
                    {currentTabObj.label}
                  </h1>
                  <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 truncate hidden sm:block">
                    {currentTabObj.subtitle}
                  </p>
                </div>
              </div>

              {/* Right Quick Stats & Controls */}
              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <div className="hidden md:flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('earnings')}
                    className="flex items-center gap-2 px-3.5 py-2 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer"
                  >
                    <TrendingUp className="w-4 h-4" />
                    <span>{formatINR(todayRevenue)} Today</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('queue')}
                    className="flex items-center gap-2 px-3.5 py-2 bg-sky-50 dark:bg-sky-950/30 rounded-xl text-sm font-bold text-sky-700 dark:text-sky-400 hover:bg-sky-100 dark:hover:bg-sky-950/50 transition-colors cursor-pointer"
                  >
                    <Users className="w-4 h-4" />
                    <span>{activeQueueCount} Active Queue</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    fetchAppointments()
                    fetchIssuedPrescriptions()
                    toast.success('Queue & records refreshed')
                  }}
                  className="p-2 sm:p-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-gray-500 dark:text-gray-400 active:scale-95 transition-all cursor-pointer"
                  title="Refresh Data"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="p-2 sm:p-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-gray-500 dark:text-gray-400 transition-all flex items-center justify-center active:scale-95 cursor-pointer"
                  aria-label="Toggle Theme"
                >
                  {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
                </button>

                <div className={`hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-xl shadow-sm text-sm font-bold ${
                  doctor?.is_verified
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white'
                    : 'bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30'
                }`}>
                  <ShieldCheck size={15} />
                  <span>{doctor?.is_verified ? 'Verified RMP' : 'Pending Verification'}</span>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Main Scrollable Content */}
        <main className="flex-1 p-3.5 sm:p-6 overflow-y-auto overflow-x-hidden">
          <div className="max-w-7xl mx-auto space-y-5">
            {!doctor?.is_verified && (
              <div className="p-4 sm:p-5 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm sm:text-base font-black text-amber-900 dark:text-amber-200">
                      Medical Council Verification Pending
                    </p>
                    <p className="text-sm text-amber-800/90 dark:text-amber-300/90 mt-0.5">
                      OzoSarthi Admin is verifying your registration ({doctor?.council_registration_number || 'N/A'} • {doctor?.council_state || 'State Council'}) on NMC IMR. Your profile will go live to patients once approved.
                    </p>
                    {doctor?.verification_notes && (
                      <p className="text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200 mt-1">
                        Admin Note: {doctor.verification_notes}
                      </p>
                    )}
                  </div>
                </div>
                {!doctor?.council_certificate_url && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('profile')}
                    className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-bold shrink-0 cursor-pointer self-start sm:self-center"
                  >
                    Upload Certificate
                  </button>
                )}
              </div>
            )}
            {activeTab === 'overview' && (
              <DoctorOverviewView
                doctor={doctor}
                allowClinic={allowClinic}
                platformCommissionPct={platformCommissionPct}
                appointments={appointments}
                issuedPrescriptions={issuedPrescriptions}
                todayRevenue={todayRevenue}
                totalRevenue={totalRevenue}
                onNavigateTab={setActiveTab}
                onCallPatient={updateAppointmentStatus}
                onStartTeleconsult={handleStartTeleconsult}
                onOpenRxModal={handleOpenRxModal}
              />
            )}

            {activeTab === 'queue' && (
              <PatientQueueView
                appointments={appointments}
                platformCommissionPct={platformCommissionPct}
                activeQueueFilter={activeQueueFilter}
                setActiveQueueFilter={setActiveQueueFilter}
                searchQuery={queueSearchQuery}
                setSearchQuery={setQueueSearchQuery}
                onUpdateStatus={updateAppointmentStatus}
                onStartTeleconsult={handleStartTeleconsult}
                onOpenRxModal={handleOpenRxModal}
                onMarkClinicCollected={markClinicFeeCollected}
                onViewIssuedRx={(rx) => {
                  setRxSearchQuery(rx.patient_name || '')
                  setActiveTab('history')
                }}
              />
            )}

            {activeTab === 'history' && (
              <PrescriptionsVaultView
                doctor={doctor}
                issuedPrescriptions={issuedPrescriptions}
                searchQuery={rxSearchQuery}
                setSearchQuery={setRxSearchQuery}
                onAmendRx={handleOpenAmendRx}
              />
            )}

            {activeTab === 'earnings' && (
              <DoctorEarningsView
                doctor={doctor}
                allowClinic={allowClinic}
                appointments={appointments}
                payoutAccount={payoutAccount}
                payoutHistory={payoutHistory}
                payoutRequests={payoutRequests}
                isLoadingPayouts={isLoadingPayouts}
                platformCommissionPct={platformCommissionPct}
                minPayoutThreshold={minPayoutThreshold}
                payoutHoldHours={payoutHoldHours}
                requireVerifiedAccount={requireVerifiedAccount}
                onSavePayoutAccount={savePayoutAccount}
                onRequestPayout={requestDoctorPayout}
                onMarkClinicCollected={markClinicFeeCollected}
                onNavigateProfile={() => setActiveTab('profile')}
              />
            )}

            {activeTab === 'timings' && (
              <DoctorScheduleView
                doctor={doctor}
                receptionConfig={receptionConfig}
                platformCommissionPct={platformCommissionPct}
                editFee={editFee}
                setEditFee={setEditFee}
                editTeleconsultFee={editTeleconsultFee}
                setEditTeleconsultFee={setEditTeleconsultFee}
                editSchedule={editSchedule}
                setEditSchedule={setEditSchedule}
                editBlockedDates={editBlockedDates}
                setEditBlockedDates={setEditBlockedDates}
                onSaveSchedule={handleSaveProfile}
                onGoToProfile={() => setActiveTab('profile')}
                isSaving={isSavingProfile}
              />
            )}

            {activeTab === 'profile' && (
              <DoctorProfileView
                doctor={doctor}
                editFee={editFee}
                setEditFee={setEditFee}
                editTeleconsultFee={editTeleconsultFee}
                setEditTeleconsultFee={setEditTeleconsultFee}
                editClinicName={editClinicName}
                setEditClinicName={setEditClinicName}
                editClinicAddress={editClinicAddress}
                setEditClinicAddress={setEditClinicAddress}
                editCity={editCity}
                setEditCity={setEditCity}
                editPhone={editPhone}
                setEditPhone={setEditPhone}
                editQualification={editQualification}
                setEditQualification={setEditQualification}
                editSpecialtySlug={editSpecialtySlug}
                setEditSpecialtySlug={setEditSpecialtySlug}
                editExperienceYears={editExperienceYears}
                setEditExperienceYears={setEditExperienceYears}
                editBio={editBio}
                setEditBio={setEditBio}
                editLanguages={editLanguages}
                setEditLanguages={setEditLanguages}
                editAvatarUrl={editAvatarUrl}
                setEditAvatarUrl={setEditAvatarUrl}
                editSignatureUrl={editSignatureUrl}
                setEditSignatureUrl={setEditSignatureUrl}
                editBlockedDates={editBlockedDates}
                setEditBlockedDates={setEditBlockedDates}
                editRegNumber={editRegNumber}
                setEditRegNumber={setEditRegNumber}
                editSchedule={editSchedule}
                setEditSchedule={setEditSchedule}
                editCouncilState={editCouncilState}
                setEditCouncilState={setEditCouncilState}
                editHprId={editHprId}
                setEditHprId={setEditHprId}
                editCertificateUrl={editCertificateUrl}
                setEditCertificateUrl={setEditCertificateUrl}
                editClinicNotice={editClinicNotice}
                setEditClinicNotice={setEditClinicNotice}
                editClinicPhotos={editClinicPhotos}
                setEditClinicPhotos={setEditClinicPhotos}
                editClinicLogoUrl={editClinicLogoUrl}
                setEditClinicLogoUrl={setEditClinicLogoUrl}
                editClinicLat={editClinicLat}
                setEditClinicLat={setEditClinicLat}
                editClinicLng={editClinicLng}
                setEditClinicLng={setEditClinicLng}
                receptionConfig={receptionConfig}
                subscriptionHistory={subscriptionHistory}
                monthlyBookingCount={monthlyBookingCount}
                doctorAnalytics={doctorAnalytics}
                onSubscribeReceptionDesk={subscribeReceptionDesk}
                onToggleShowReceptionContact={toggleShowReceptionContact}
                onNavigateTimings={() => setActiveTab('timings')}
                onSaveProfile={handleSaveProfile}
                isSaving={isSavingProfile}
              />
            )}
          </div>
        </main>
      </div>

      {/* Digital Prescription (Rx) Writer Modal */}
      <WriteRxModal
        appointment={selectedAppointmentForRx}
        editingRx={editingRxRecord}
        rxDiagnosis={rxDiagnosis}
        setRxDiagnosis={setRxDiagnosis}
        rxMedicines={rxMedicines}
        onAddMedicineRow={handleAddMedicineRow}
        onMedicineChange={handleMedicineChange}
        onRemoveMedicineRow={handleRemoveMedicineRow}
        onApplyTemplate={handleApplyRxTemplate}
        rxVitals={rxVitals}
        setRxVitals={setRxVitals}
        rxInvestigations={rxInvestigations}
        setRxInvestigations={setRxInvestigations}
        rxAdvice={rxAdvice}
        setRxAdvice={setRxAdvice}
        rxFollowUpDate={rxFollowUpDate}
        setRxFollowUpDate={setRxFollowUpDate}
        isSubmittingRx={isSubmittingRx}
        onClose={() => {
          setSelectedAppointmentForRx(null)
          setEditingRxRecord(null)
        }}
        onSubmit={handleSubmitRx}
      />

      {/* Dedicated Dual-Panel Video Consultation Workstation */}
      {activeTeleconsultAppointment && (
        <DoctorTeleconsultWorkstation
          appointment={activeTeleconsultAppointment}
          onClose={() => {
            setActiveTeleconsultAppointment(null)
            fetchAppointments()
          }}
          onPrescriptionIssued={() => {
            fetchAppointments()
            fetchIssuedPrescriptions()
          }}
        />
      )}
    </div>
  )
}
