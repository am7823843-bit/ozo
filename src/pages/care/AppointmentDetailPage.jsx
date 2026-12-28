import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Link, useParams, useLocation, useNavigate } from 'react-router-dom'
import QRCode from 'react-qr-code'
import { hasActiveReceptionSubscription } from '../../utils/receptionSubscription'
import {
  ArrowLeft, Calendar, Clock, MapPin, Stethoscope, FileText,
  CheckCircle, ShoppingBag, Phone, Printer, Video, Paperclip,
  Eye, Headphones, Send, MessageCircle, AlertTriangle, ShieldCheck,
  User, CreditCard, ExternalLink, XCircle
} from 'lucide-react'
import { useCareStore } from '../../stores/careStore'
import { useAuthStore } from '../../stores/authStore'
import { useCartStore } from '../../stores/cartStore'
import { resolveContactInfo } from '../../config/contactDefaults'
import { CARE_MEDICINES_ENABLED } from '../../config/careConfig'
import SEO from '../../components/SEO'
import { supabase } from '../../lib/supabase'
import toast from 'react-hot-toast'
import {
  isAppointmentOver,
  isOnlinePaymentPending,
  canJoinAppointmentVideo,
  formatDoctorName,
  formatPaymentLabel
} from '../../utils/careAppointmentUtils'

const ISSUE_CATEGORIES = [
  { id: 'doctor_unavailable', label: "Doctor didn't join" },
  { id: 'prescription_missing', label: 'Rx missing or wrong' },
  { id: 'technical_problem', label: 'Audio / Video problem' },
  { id: 'billing_issue', label: 'Payment / Fee query' },
  { id: 'reschedule_followup', label: 'Reschedule / Follow-up' },
  { id: 'other', label: 'Other issue' }
]

export default function AppointmentDetailPage() {
  const { appointmentId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const contactConfig = useCartStore(state => state.contactConfig)
  const { carePhone } = resolveContactInfo(contactConfig)
  const {
    myAppointments,
    fetchMyAppointments,
    cancelAppointment,
    applyThemeVariables
  } = useCareStore()

  const stateAppointment = location.state?.appointment || null
  const initialTab = location.state?.initialTab || 'details'

  const cachedAppointment = myAppointments?.find((a) => String(a.id) === String(appointmentId)) || null
  const [appointment, setAppointment] = useState(stateAppointment || cachedAppointment)
  const [isLoading, setIsLoading] = useState(!(stateAppointment || cachedAppointment))
  const [activeTab, setActiveTab] = useState(initialTab)
  const [printMode, setPrintMode] = useState(null) // 'rx' | 'token' | null

  // Support ticket state
  const [selectedIssueCategory, setSelectedIssueCategory] = useState(ISSUE_CATEGORIES[0].id)
  const [issueDetails, setIssueDetails] = useState('')
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false)
  const [ticketSubmittedSuccess, setTicketSubmittedSuccess] = useState(false)
  const [createdTicketId, setCreatedTicketId] = useState(null)
  const [appointmentTickets, setAppointmentTickets] = useState([])
  const [loadingTickets, setLoadingTickets] = useState(false)

  const loadAppointmentTickets = async (aptObj) => {
    const target = aptObj || appointment
    if (!target?.id) return
    setLoadingTickets(true)
    try {
      const { data, error } = await supabase.rpc('get_care_appointment_tickets', {
        p_appointment_id: target.id,
        p_patient_phone: target.patient_phone || user?.phone || null
      })
      if (!error && Array.isArray(data)) {
        setAppointmentTickets(data)
      }
    } catch (err) {
      console.error('[AppointmentDetailPage] Failed to load tickets:', err)
    } finally {
      setLoadingTickets(false)
    }
  }

  useEffect(() => {
    applyThemeVariables()
  }, [])

  useEffect(() => {
    if (location.state?.initialTab) {
      setActiveTab(location.state.initialTab)
    }
  }, [location.state?.initialTab])

  useEffect(() => {
    let cancelled = false

    const loadAppointment = async () => {
      if (!appointmentId) {
        setIsLoading(false)
        return
      }

      if (!appointment) {
        setIsLoading(true)
      }

      try {
        const { data, error } = await supabase
          .from('care_appointments')
          .select('*, care_doctors(*), care_prescriptions(*)')
          .eq('id', appointmentId)
          .maybeSingle()

        if (!cancelled && !error && data) {
          setAppointment(data)
          setIsLoading(false)
          return
        }

        const defaultPhone = user?.phone || user?.user_metadata?.phone || ''
        if (defaultPhone) {
          const list = await fetchMyAppointments(defaultPhone)
          const found = list?.find((a) => String(a.id) === String(appointmentId))
          if (!cancelled && found) {
            setAppointment(found)
          }
        }
      } catch (err) {
        console.error('[AppointmentDetailPage] Failed to load appointment:', err)
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    loadAppointment()
    return () => {
      cancelled = true
    }
  }, [appointmentId, user?.phone])

  useEffect(() => {
    if (appointment?.id) {
      loadAppointmentTickets(appointment)
    }
  }, [appointment?.id])

  const triggerPrint = (mode) => {
    setPrintMode(mode)
    document.body.classList.add('hide-root-on-print')
    setTimeout(() => {
      window.print()
      setTimeout(() => {
        document.body.classList.remove('hide-root-on-print')
      }, 500)
    }, 100)
  }

  const handleCancel = async () => {
    if (!appointment) return
    if (!window.confirm('Are you sure you want to cancel this appointment token?')) return
    const phone = appointment.patient_phone || user?.phone || user?.user_metadata?.phone || null
    const ok = await cancelAppointment(appointment.id, phone)
    if (ok) {
      setAppointment((prev) => (prev ? { ...prev, status: 'cancelled' } : prev))
    }
  }

  const handleCreateSupportTicket = async (e) => {
    e.preventDefault()
    if (!issueDetails.trim()) {
      toast.error('Please describe the issue in brief')
      return
    }

    const doctor = appointment?.care_doctors
    const isVideo = appointment?.consultation_type === 'teleconsult' || appointment?.consultation_mode === 'teleconsult'

    setIsSubmittingTicket(true)
    const categoryLabel = ISSUE_CATEGORIES.find((c) => c.id === selectedIssueCategory)?.label || 'Consultation Issue'
    const subject = `Care Consultation Issue: ${categoryLabel} (Ref: ${appointment.appointment_number})`
    const messageContent = `[APPOINTMENT DETAILS]
Reference: ${appointment.appointment_number}
Token: #${appointment.token_number || '1'}
Doctor: ${formatDoctorName(doctor?.full_name, 'Practitioner')} (${doctor?.specialty_slug || 'General'})
Date & Slot: ${appointment.appointment_date} (${appointment.time_slot})
Patient Name: ${appointment.patient_name} (${appointment.patient_phone || user?.phone || 'N/A'})
Type: ${isVideo ? 'Video Teleconsultation' : 'In-Clinic OPD'}

[ISSUE DESCRIPTION]
Category: ${categoryLabel}
Details: ${issueDetails.trim()}`

    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc('submit_care_support_ticket', {
        p_appointment_id: appointment.id,
        p_category: categoryLabel,
        p_subject: subject,
        p_message: messageContent,
        p_patient_phone: appointment.patient_phone || user?.phone || null
      })

      let ticketId = rpcData?.id || null

      if (rpcError) {
        const errText = String(rpcError.message || rpcError.code || '')
        const isMissingRpc = rpcError.code === 'PGRST202' || rpcError.code === '42883' || /Could not find the function/i.test(errText)
        if (!isMissingRpc) throw rpcError

        const { data: inserted, error: insertErr } = await supabase
          .from('support_tickets')
          .insert({
            user_id: user?.id || null,
            care_appointment_id: appointment.id,
            issue_category: categoryLabel,
            patient_name: appointment.patient_name || null,
            patient_phone: appointment.patient_phone || null,
            subject,
            message: messageContent,
            status: 'open',
            priority: 'high'
          })
          .select()
          .single()

        if (insertErr) throw insertErr
        ticketId = inserted?.id

        if (ticketId) {
          await supabase.from('support_ticket_messages').insert({
            ticket_id: ticketId,
            sender_id: user?.id || null,
            sender_role: 'user',
            message: messageContent
          })
        }
      }

      setTicketSubmittedSuccess(true)
      setCreatedTicketId(ticketId)
      setIssueDetails('')
      toast.success('Support ticket submitted! Admin & Care Support can now view it.')
      loadAppointmentTickets(appointment)
    } catch (err) {
      console.error('Failed to submit ticket:', err)
      toast.error(err?.message || 'Failed to submit support ticket. Please try again.')
    } finally {
      setIsSubmittingTicket(false)
    }
  }

  const handleOpenLiveChat = (ticketIdOverride = null) => {
    navigate('/help?chat=open', {
      state: {
        openChat: true,
        ticketId: ticketIdOverride || createdTicketId || appointmentTickets[0]?.id || null,
        subject: `Care Ref: ${appointment?.appointment_number || ''}`
      }
    })
  }

  const renderStatusBadge = (status, apt) => {
    if (apt && isAppointmentOver(apt)) {
      if (status === 'cancelled' || status === 'canceled') {
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-400 border border-slate-200/80 dark:border-white/10">
            Cancelled
          </span>
        )
      }
      if (status === 'completed') {
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300 border border-sky-200 dark:border-sky-800/70">
            <CheckCircle className="w-3 h-3 shrink-0" />
            <span>Completed</span>
          </span>
        )
      }
      return (
        <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-400 border border-slate-200 dark:border-white/10">
          <Clock className="w-3 h-3 shrink-0" />
          <span>Ended</span>
        </span>
      )
    }

    switch (status) {
      case 'booked':
        if (apt && isOnlinePaymentPending(apt)) {
          return (
            <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70">
              <Clock className="w-3 h-3 shrink-0" />
              <span>Payment Pending</span>
            </span>
          )
        }
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70">
            <Clock className="w-3 h-3 shrink-0" />
            <span>Confirmed</span>
          </span>
        )
      case 'in_consultation':
        return (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 animate-pulse">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span>In Call</span>
          </span>
        )
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300 border border-sky-200 dark:border-sky-800/70">
            <CheckCircle className="w-3 h-3 shrink-0" />
            <span>Completed</span>
          </span>
        )
      case 'cancelled':
      case 'canceled':
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-400 border border-slate-200/80 dark:border-white/10">
            Cancelled
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 dark:bg-white/5 dark:text-slate-300 capitalize">
            {status?.replace(/_/g, ' ')}
          </span>
        )
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50/50 dark:bg-[#0c1015] text-slate-900 dark:text-white flex flex-col items-center justify-center p-6 font-sans">
        <div className="w-9 h-9 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Loading consultation details...</p>
      </div>
    )
  }

  if (!appointment) {
    return (
      <div className="min-h-screen bg-gray-50/50 dark:bg-[#0c1015] text-slate-900 dark:text-white flex flex-col items-center justify-center p-6 font-sans">
        <div className="bg-white dark:bg-[#121820] rounded-3xl p-8 max-w-md w-full border border-slate-200/90 dark:border-white/10 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-white/5 flex items-center justify-center mx-auto text-slate-400">
            <Calendar className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-lg font-display font-black text-slate-900 dark:text-white">
              Consultation Not Found
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              This appointment record could not be loaded directly. Search with your registered phone number in My Appointments.
            </p>
          </div>
          <Link
            to="/care/my-appointments"
            className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
          >
            <ArrowLeft size={15} />
            <span>Back to My Appointments</span>
          </Link>
        </div>
      </div>
    )
  }

  const doctor = appointment.care_doctors
  const rx = Array.isArray(appointment.care_prescriptions)
    ? appointment.care_prescriptions[0]
    : appointment.care_prescriptions
  const attachments = Array.isArray(appointment.attachments) ? appointment.attachments : []
  const isVideoConsult = appointment.consultation_type === 'teleconsult' || appointment.consultation_mode === 'teleconsult'
  const isOver = isAppointmentOver(appointment)
  const paymentPending = isOnlinePaymentPending(appointment)
  const canJoinVideo = canJoinAppointmentVideo(appointment)
  const canCancel = appointment.status === 'booked' && !isOver
  const isPaidOnline = ['paid', 'captured'].includes(String(appointment.payment_status || '').toLowerCase())

  return (
    <div className="min-h-screen bg-gray-50/50 dark:bg-[#0c1015] text-slate-900 dark:text-white pb-28 sm:pb-16 font-sans">
      <SEO
        title={`Appointment Token #${appointment.token_number || ''} | OzoSarthi`}
        description="View OPD appointment token status and digital prescription on OzoSarthi."
        robots="noindex, nofollow"
        siteName="OzoSarthi"
      />
      {/* Sticky Top Action Bar */}
      <div className="sticky top-0 z-30 bg-white/85 dark:bg-[#0c1015]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-white/10">
        <div className="max-w-4xl mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-2">
          <Link
            to="/care/my-appointments"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-display font-bold text-slate-700 dark:text-slate-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>All Tokens</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => triggerPrint('token')}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Printer size={13} />
              <span>Token Slip</span>
            </button>

            {doctor?.clinic_phone && (
              <a
                href={`tel:${doctor.clinic_phone}`}
                className="px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <Phone size={13} />
                <span className="hidden xs:inline">Call Clinic</span>
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="max-w-4xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 space-y-4">
        {/* Hero Summary Card */}
        <div className="bg-white dark:bg-[#121820] rounded-2xl sm:rounded-3xl border border-slate-200/90 dark:border-white/10 shadow-xs overflow-hidden">
          {/* Status & Reference Strip (always clean 1-line) */}
          <div className="px-4 sm:px-5 py-2.5 bg-slate-50/90 dark:bg-white/[0.025] border-b border-slate-100 dark:border-white/5 flex items-center justify-between gap-2">
            {renderStatusBadge(appointment.status, appointment)}
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
              #{appointment.appointment_number}
            </span>
          </div>

          {/* Doctor & Token Block */}
          <div className="p-4 sm:p-5 space-y-3.5">
            <div className="flex items-start gap-3 sm:gap-4">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 flex flex-col items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0 shadow-xs">
                <span className="text-[8px] sm:text-[9px] font-bold uppercase tracking-wider leading-none opacity-80">Token</span>
                <span className="text-lg sm:text-xl font-black leading-tight mt-0.5">#{appointment.token_number || '1'}</span>
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h1 className="text-base sm:text-lg font-display font-black text-slate-900 dark:text-white leading-tight truncate">
                    {formatDoctorName(doctor?.full_name)}
                  </h1>
                  {doctor?.id && (
                    <Link
                      to={`/care/doctor/${doctor.id}`}
                      className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                    >
                      <span>Profile</span>
                      <ExternalLink size={11} />
                    </Link>
                  )}
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 truncate capitalize">
                  {[doctor?.specialty_slug?.replace(/_/g, ' ') || 'General', doctor?.qualification].filter(Boolean).join(' • ')}
                </p>

                <div className="flex items-center gap-2 pt-0.5 min-w-0">
                  <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap ${
                    isVideoConsult
                      ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/60'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-white/10'
                  }`}>
                    {isVideoConsult ? <Video size={10} /> : <Stethoscope size={10} />}
                    <span>{isVideoConsult ? 'Video' : 'OPD'}</span>
                  </span>

                  {(doctor?.clinic_name || doctor?.clinic_address) && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 min-w-0 truncate">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">
                        {[doctor?.clinic_name, doctor?.clinic_address].filter(Boolean).join(', ')}
                      </span>
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Live Video Call Banner */}
            {canJoinVideo && (
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-600/15 to-teal-600/15 border border-emerald-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Video Room Ready • Token #{appointment.token_number || '1'}
                </p>
                <Link
                  to={`/care/room/${appointment.id}`}
                  className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all"
                >
                  <Video size={14} className="animate-pulse" />
                  <span>Join Video Call</span>
                </Link>
              </div>
            )}

            {paymentPending && appointment.status !== 'cancelled' && !isOver && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle size={16} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                    Online payment is pending. Your token and video consultation room remain locked until payment is completed.
                  </p>
                </div>
                {doctor?.id && (
                  <Link
                    to={`/care/book-appointment/${doctor.id}?mode=${isVideoConsult ? 'video' : 'opd'}`}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs text-center shrink-0 transition-colors"
                  >
                    Book &amp; Pay Again
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Mobile-Optimized Segmented Tab Switcher */}
        <div className={`w-full p-1 rounded-2xl bg-white dark:bg-[#121820] border border-slate-200/90 dark:border-white/10 shadow-xs grid ${rx ? 'grid-cols-3' : 'grid-cols-2'} gap-1 overflow-hidden`}>
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`min-w-0 w-full py-2.5 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer ${
              activeTab === 'details'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5'
            }`}
          >
            <Calendar size={13} className="shrink-0" />
            <span className="truncate">Overview</span>
          </button>

          {rx && (
            <button
              type="button"
              onClick={() => setActiveTab('rx')}
              className={`min-w-0 w-full py-2.5 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer ${
                activeTab === 'rx'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              <FileText size={13} className="shrink-0" />
              <span className="truncate xs:hidden">Rx ({rx.medicines?.length || 0})</span>
              <span className="truncate hidden xs:inline">Digital Rx ({rx.medicines?.length || 0})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('help')}
            className={`min-w-0 w-full py-2.5 px-1.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer ${
              activeTab === 'help'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-600 dark:hover:text-rose-400'
            }`}
          >
            <Headphones size={13} className="shrink-0" />
            <span className="truncate">
              Get Help{appointmentTickets.length > 0 ? ` (${appointmentTickets.length})` : ''}
            </span>
          </button>
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'details' && (
          <div className="space-y-3.5">
            {/* Schedule, Fee & Patient Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Schedule */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#121820] border border-slate-200/90 dark:border-white/10 space-y-1.5 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Schedule
                </span>
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Calendar size={14} className="text-emerald-500 shrink-0" />
                  <span>{appointment.appointment_date}</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                  <Clock size={13} className="text-slate-400 shrink-0" />
                  <span>{appointment.time_slot || 'OPD Queue'}</span>
                </div>
              </div>

              {/* Fee & Payment */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#121820] border border-slate-200/90 dark:border-white/10 space-y-1.5 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Fee &amp; Payment
                </span>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CreditCard size={14} className="text-emerald-500 shrink-0" />
                    <span className="text-base font-black text-emerald-600 dark:text-emerald-400">
                      ₹{Number(appointment.consultation_fee || 500).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap ${
                    isPaidOnline
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                      : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300'
                  }`}>
                    {formatPaymentLabel(appointment.payment_status)}
                  </span>
                </div>
              </div>

              {/* Patient */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#121820] border border-slate-200/90 dark:border-white/10 space-y-1.5 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Patient
                </span>
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <User size={14} className="text-emerald-500 shrink-0" />
                  <span>
                    {appointment.patient_name}
                    {appointment.patient_age ? ` (${appointment.patient_age}y)` : ''}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {[appointment.patient_gender, appointment.patient_phone || user?.phone].filter(Boolean).join(' • ') || 'On file'}
                </p>
              </div>

              {/* Symptoms */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#121820] border border-slate-200/90 dark:border-white/10 space-y-1.5 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Symptoms / Notes
                </span>
                <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {appointment.symptoms || appointment.symptoms_description || 'General consultation'}
                </p>
              </div>
            </div>

            {/* Attached Health Records */}
            {attachments.length > 0 && (
              <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#121820] border border-slate-200/90 dark:border-white/10 space-y-3 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Paperclip size={13} />
                  <span>Uploaded Medical Records ({attachments.length})</span>
                </span>
                <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 gap-2">
                  {attachments.map((file, idx) => (
                    <a
                      key={idx}
                      href={file.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/30 hover:bg-slate-100 dark:hover:bg-white/5 border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-200 text-xs font-semibold transition-colors"
                    >
                      <Eye size={14} className="text-emerald-500 shrink-0" />
                      <span className="truncate">{file.name || `Report ${idx + 1}`}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Secondary Token Actions */}
            <div className="flex flex-col xs:flex-row items-stretch xs:items-center justify-between gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => triggerPrint('token')}
                className="flex-1 sm:flex-initial px-4 py-3 sm:py-2.5 rounded-xl bg-white dark:bg-[#121820] border border-slate-200 dark:border-white/10 hover:border-emerald-500 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Printer size={14} className="text-emerald-600 dark:text-emerald-400" />
                <span>Print Token Slip</span>
              </button>

              {canCancel && (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="flex-1 sm:flex-initial px-4 py-3 sm:py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/50 hover:bg-rose-100 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <XCircle size={14} />
                  <span>Cancel Token</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: DIGITAL PRESCRIPTION (e-Rx) */}
        {activeTab === 'rx' && rx && (
          <div className="space-y-4">
            {/* Diagnosis & Issue Info Card */}
            <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/50 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  Clinical Diagnosis &amp; Assessment
                </span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  Issued: {new Date(rx.created_at || Date.now()).toLocaleDateString('en-IN')}
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {rx.diagnosis || 'Clinical OPD Assessment'}
              </h2>
              <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                Reg. No: {doctor?.council_registration_number || doctor?.registration_number || 'NMC / RMP Verified'}
              </p>
            </div>

            {/* Prescribed Medications — Mobile Card Stack + Desktop Table */}
            <div className="space-y-2.5">
              <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2 px-1">
                <span className="text-emerald-600 dark:text-emerald-400 font-serif font-black text-lg italic leading-none">℞</span>
                <span>Prescribed Medications</span>
              </h3>

              {/* Mobile Friendly Medicine Cards */}
              <div className="sm:hidden space-y-2.5">
                {rx.medicines && rx.medicines.length > 0 ? (
                  rx.medicines.map((m, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-2xl bg-white dark:bg-[#121820] border border-slate-200/90 dark:border-white/10 space-y-2 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                          {idx + 1}. {m.name || m.medicine}
                        </h4>
                        <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-mono font-bold text-xs shrink-0">
                          {m.dosage || '1-0-1'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 font-semibold text-slate-700 dark:text-slate-300">
                          Duration: {m.duration || '5 Days'}
                        </span>
                        <span>• {m.instructions || 'After meals'}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-5 rounded-2xl bg-white dark:bg-[#121820] border border-slate-200/90 dark:border-white/10 text-center text-xs text-slate-400">
                    General medications prescribed during clinical consultation.
                  </div>
                )}
              </div>

              {/* Desktop Table */}
              <div className="hidden sm:block bg-white dark:bg-[#121820] border border-slate-200/90 dark:border-white/10 rounded-2xl overflow-hidden shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-white/5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="p-3.5">#</th>
                      <th className="p-3.5">Medicine &amp; Strength</th>
                      <th className="p-3.5">Dosage</th>
                      <th className="p-3.5">Duration</th>
                      <th className="p-3.5">Instructions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {rx.medicines && rx.medicines.length > 0 ? (
                      rx.medicines.map((m, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.02]">
                          <td className="p-3.5 font-bold text-slate-400">{idx + 1}</td>
                          <td className="p-3.5 font-bold text-slate-900 dark:text-white">
                            {m.name || m.medicine}
                          </td>
                          <td className="p-3.5 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {m.dosage || '1-0-1'}
                          </td>
                          <td className="p-3.5 text-slate-700 dark:text-slate-300">{m.duration || '5 Days'}</td>
                          <td className="p-3.5 text-slate-500">{m.instructions || 'After meals'}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="p-5 text-center text-slate-400">
                          General medications prescribed during clinical consultation.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Doctor Advice & Follow-up */}
            {(rx.general_advice || rx.follow_up_date) && (
              <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 space-y-2">
                <span className="font-bold text-amber-900 dark:text-amber-300 block text-xs uppercase tracking-wider">
                  Doctor&apos;s Advice &amp; Precautions
                </span>
                <p className="text-amber-900 dark:text-amber-300/90 text-xs sm:text-sm leading-relaxed">
                  {rx.general_advice || 'Follow prescribed dosage and complete the course as directed.'}
                </p>
                {rx.follow_up_date && (
                  <p className="pt-1 text-xs font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                    <Calendar size={13} />
                    <span>Follow-up Date: {rx.follow_up_date}</span>
                  </p>
                )}
              </div>
            )}

            {/* Legal Notice */}
            <div className="p-3.5 rounded-2xl bg-white dark:bg-[#121820] border border-slate-200/80 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-2">
              <ShieldCheck size={15} className="text-emerald-500 shrink-0 mt-0.5" />
              <span>
                Digitally generated under Telemedicine Practice Guidelines 2020. Valid e-Prescription issued after doctor verification.
              </span>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              {CARE_MEDICINES_ENABLED && (
                <button
                  type="button"
                  onClick={() => navigate('/care/order-medicines', { state: { preselectedRx: { ...rx, care_doctors: doctor, appointment } } })}
                  className="flex-1 py-3 px-4 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold text-xs flex items-center justify-center gap-2 hover:opacity-95 transition-all cursor-pointer shadow-md"
                >
                  <ShoppingBag size={15} />
                  <span>Order Medicines (1-Click)</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => triggerPrint('rx')}
                className="flex-1 sm:flex-initial py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
              >
                <Printer size={15} />
                <span>Print / Save Digital Rx</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: GET HELP */}
        {activeTab === 'help' && (
          <div className="space-y-4">
            {/* Existing Tickets & Live Admin Replies */}
            {loadingTickets ? (
              <div className="bg-white dark:bg-[#121820] rounded-2xl p-4 border border-slate-200/90 dark:border-white/10 text-xs text-slate-400 text-center">
                Checking ticket updates...
              </div>
            ) : appointmentTickets.length > 0 && (
              <div className="bg-white dark:bg-[#121820] rounded-3xl p-4 sm:p-5 border border-slate-200/90 dark:border-white/10 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Reported Issues for This Token ({appointmentTickets.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenLiveChat(appointmentTickets[0]?.id)}
                    className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Open Live Chat →
                  </button>
                </div>

                <div className="space-y-2.5">
                  {appointmentTickets.map((tkt) => {
                    const agentReplies = Array.isArray(tkt.messages)
                      ? tkt.messages.filter((m) => m.sender_role === 'agent')
                      : []
                    return (
                      <div
                        key={tkt.id}
                        className="p-3.5 rounded-2xl bg-slate-50 dark:bg-black/25 border border-slate-200/70 dark:border-white/10 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            #{String(tkt.id).slice(0, 8).toUpperCase()}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            tkt.status === 'resolved' || tkt.status === 'closed'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : tkt.status === 'in_progress'
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                              : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          }`}>
                            {String(tkt.status || 'open').replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {tkt.issue_category || tkt.subject}
                        </p>
                        {agentReplies.length > 0 && (
                          <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
                            <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-400 block">
                              Care Admin Reply
                            </span>
                            <p>{agentReplies[agentReplies.length - 1].message}</p>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="bg-white dark:bg-[#121820] rounded-3xl p-4 sm:p-6 border border-slate-200/90 dark:border-white/10 shadow-xs space-y-4">
              {ticketSubmittedSuccess ? (
                <div className="p-6 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 text-center space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-500 text-white flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/20">
                    <CheckCircle size={28} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Issue Reported Successfully</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
                      Your query for Token #{appointment.token_number} (Ref: {appointment.appointment_number}) has been registered under ticket{' '}
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        {createdTicketId ? `#${String(createdTicketId).slice(0, 8).toUpperCase()}` : 'Submitted'}
                      </strong>.
                    </p>
                  </div>
                  <div className="flex flex-col xs:flex-row items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handleOpenLiveChat(createdTicketId)}
                      className="w-full xs:w-auto px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                    >
                      <MessageCircle size={14} />
                      <span>Track in Support Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTicketSubmittedSuccess(false)}
                      className="w-full xs:w-auto px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-white/10 text-slate-800 dark:text-slate-200 font-bold text-xs cursor-pointer hover:bg-slate-300 dark:hover:bg-white/15"
                    >
                      Report Another
                    </button>
                  </div>
                </div>
              ) : (
              <form onSubmit={handleCreateSupportTicket} className="space-y-3.5">
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-900/40 flex items-center gap-2 text-rose-700 dark:text-rose-300 text-xs font-bold">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span className="truncate">Report Issue • Token #{appointment.token_number || '1'} ({formatDoctorName(doctor?.full_name)})</span>
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-900 dark:text-white text-xs block">
                    Issue Category *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ISSUE_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedIssueCategory(cat.id)}
                        className={`px-3.5 py-2.5 rounded-xl text-left text-xs font-medium border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          selectedIssueCategory === cat.id
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-700 dark:text-rose-300 shadow-xs'
                            : 'bg-slate-50/70 dark:bg-black/25 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <span>{cat.label}</span>
                        <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                          selectedIssueCategory === cat.id ? 'border-rose-500 bg-rose-500' : 'border-slate-400'
                        }`}>
                          {selectedIssueCategory === cat.id && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-900 dark:text-white text-xs block mb-1.5">
                    Details *
                  </label>
                  <textarea
                    rows={3}
                    value={issueDetails}
                    onChange={(e) => setIssueDetails(e.target.value)}
                    placeholder="Briefly describe your issue..."
                    className="w-full bg-slate-50 dark:bg-black/30 border border-slate-200 dark:border-white/10 rounded-2xl p-3 text-slate-900 dark:text-white placeholder-slate-400 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500"
                    required
                  />
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-0.5">
                  <button
                    type="submit"
                    disabled={isSubmittingTicket}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingTicket ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Submitting...</span>
                      </>
                    ) : (
                      <>
                        <Send size={14} />
                        <span>Submit Ticket</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenLiveChat()}
                    className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <MessageCircle size={14} />
                    <span>Live Chat</span>
                  </button>
                </div>
              </form>
              )}
            </div>
          </div>
        )}
      </div>

      {/* PRINT PORTAL 1: A4 PRINTABLE PRESCRIPTION */}
      {printMode === 'rx' && rx && typeof document !== 'undefined' && createPortal(
        <div id="print-prescription-container" className="hidden print:block bg-white text-gray-900 p-8 font-sans max-w-[800px] mx-auto">
          <div className="flex justify-between items-start border-b-2 border-emerald-700 pb-4 mb-4">
            <div>
              <h2 className="text-xl font-black text-emerald-900 uppercase tracking-tight">
                {formatDoctorName(doctor?.full_name, 'Consultant Physician')}
              </h2>
              <p className="text-xs font-bold text-gray-700 mt-0.5">
                {doctor?.qualification || 'MBBS, MD'}
              </p>
              <p className="text-[11px] text-gray-600 font-mono mt-0.5">
                Council Reg No: <strong className="text-gray-900">{doctor?.council_registration_number || doctor?.registration_number || 'NMC / Verified'}</strong>
              </p>
              <p className="text-[11px] text-gray-600 mt-0.5">
                Specialty: <strong className="capitalize">{doctor?.specialty_slug?.replace(/_/g, ' ') || 'General Medicine'}</strong>
              </p>
            </div>

            <div className="text-right flex items-start gap-3 justify-end">
              {doctor?.clinic_logo_url && hasActiveReceptionSubscription(doctor) && (
                <img
                  src={doctor.clinic_logo_url}
                  alt={doctor.clinic_name || 'Clinic Logo'}
                  className="h-12 w-12 object-contain rounded border border-gray-200 p-1"
                />
              )}
              <div>
                <h3 className="text-sm font-extrabold text-gray-900 uppercase">
                  {doctor?.clinic_name || 'OzoSarthi Health Partner Clinic'}
                </h3>
                <p className="text-[11px] text-gray-600 max-w-[240px] leading-tight mt-0.5">
                  {doctor?.clinic_address || doctor?.city || 'Aurangabad, Bihar'}
                </p>
                <div className="mt-2 inline-block px-2.5 py-1 bg-emerald-50 border border-emerald-300 rounded text-[10px] font-bold text-emerald-900">
                  DIGITAL PRESCRIPTION (e-Rx)
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50 border border-gray-200 rounded-lg p-3 text-xs mb-5">
            <div>
              <span className="text-gray-500 block text-[10px] uppercase font-bold">Patient Name</span>
              <strong className="text-gray-900 text-sm">{rx.patient_name || appointment.patient_name || 'Patient'}</strong>
            </div>
            <div>
              <span className="text-gray-500 block text-[10px] uppercase font-bold">Age / Gender</span>
              <span className="text-gray-800 font-semibold">
                {appointment.patient_age ? `${appointment.patient_age} Yrs` : '—'} / {appointment.patient_gender || '—'}
              </span>
            </div>
            <div>
              <span className="text-gray-500 block text-[10px] uppercase font-bold">Token / Booking Ref</span>
              <strong className="text-emerald-800 font-mono">
                #{appointment.token_number || '1'} ({appointment.appointment_number || rx.prescription_number || 'OPD'})
              </strong>
            </div>
            <div>
              <span className="text-gray-500 block text-[10px] uppercase font-bold">Consultation Date</span>
              <span className="text-gray-800 font-semibold">
                {new Date(rx.created_at || Date.now()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
            </div>
          </div>

          <div className="mb-5 pb-3 border-b border-gray-200 text-xs">
            <span className="text-gray-500 uppercase font-bold text-[10px] block mb-1">Clinical Diagnosis &amp; Assessment</span>
            <p className="text-sm font-bold text-gray-900 bg-emerald-50/50 border border-emerald-100 p-2.5 rounded">
              {rx.diagnosis || rx.symptoms || 'General OPD Examination & Assessment'}
            </p>
          </div>

          <div className="mb-6">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-2xl font-serif italic font-black text-emerald-800 leading-none">℞</span>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-gray-800">Prescribed Medicines</h4>
            </div>

            <table className="w-full border-collapse border border-gray-300 text-xs">
              <thead>
                <tr className="bg-gray-100 text-gray-800 font-bold border-b border-gray-300">
                  <th className="p-2.5 text-center border-r border-gray-300 w-10">#</th>
                  <th className="p-2.5 text-left border-r border-gray-300">Medicine &amp; Strength</th>
                  <th className="p-2.5 text-center border-r border-gray-300 w-28">Dosage (M-A-N)</th>
                  <th className="p-2.5 text-center border-r border-gray-300 w-24">Duration</th>
                  <th className="p-2.5 text-left">Instructions</th>
                </tr>
              </thead>
              <tbody>
                {rx.medicines && rx.medicines.length > 0 ? (
                  rx.medicines.map((med, idx) => (
                    <tr key={idx} className={`border-b border-gray-200 ${idx % 2 === 1 ? 'bg-gray-50' : 'bg-white'}`}>
                      <td className="p-2.5 text-center font-bold text-gray-500 border-r border-gray-300">{idx + 1}</td>
                      <td className="p-2.5 font-bold text-gray-900 border-r border-gray-300">
                        {med.name || med.medicine}
                      </td>
                      <td className="p-2.5 text-center font-mono font-bold text-emerald-800 border-r border-gray-300">
                        {med.dosage || '1 - 0 - 1'}
                      </td>
                      <td className="p-2.5 text-center font-semibold text-gray-700 border-r border-gray-300">
                        {med.duration || '5 Days'}
                      </td>
                      <td className="p-2.5 text-gray-700 font-medium">
                        {med.instructions || 'After food'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="p-4 text-center text-gray-500 italic">
                      Standard medication as instructed during clinical consultation.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8 text-xs">
            <div className="border border-gray-200 rounded p-3 bg-gray-50/50">
              <strong className="block text-gray-700 uppercase text-[10px] font-extrabold mb-1">Doctor Advice &amp; Precautions</strong>
              <p className="text-gray-800 leading-relaxed">
                {rx.general_advice || 'Take adequate rest, maintain hydration, and follow dosage instructions.'}
              </p>
            </div>

            <div className="border border-gray-200 rounded p-3 bg-gray-50/50 flex flex-col justify-between">
              <div>
                <strong className="block text-gray-700 uppercase text-[10px] font-extrabold mb-1">Follow-up Consultation</strong>
                <p className="text-gray-900 font-bold">
                  {rx.follow_up_date ? `Next Visit on: ${rx.follow_up_date}` : 'As required or if symptoms persist after 5 days.'}
                </p>
              </div>
              <div className="mt-3 text-[10px] text-gray-500 font-mono">
                Teleconsultation verified under NMC 2020 Guidelines
              </div>
            </div>
          </div>

          <div className="flex justify-between items-end pt-4 border-t-2 border-gray-200 mb-6">
            <div className="text-[10px] text-gray-500 max-w-sm leading-relaxed">
              <p className="font-semibold text-gray-700">Dispensing Chemist Instructions:</p>
              <p>This is a valid e-Prescription under Indian Telemedicine Practice Guidelines 2020 &amp; IT Act 2000.</p>
            </div>

            <div className="flex items-end gap-4">
              {doctor?.id && hasActiveReceptionSubscription(doctor) && (
                <div className="text-center border border-gray-200 rounded p-1.5 bg-white">
                  <QRCode
                    value={`https://ozosarthi.online/care/doctor/${doctor.id}`}
                    size={54}
                  />
                  <span className="block text-[8px] font-bold text-gray-500 mt-0.5 uppercase">
                    Scan to Re-Book
                  </span>
                </div>
              )}
              <div className="text-right">
                <div className="inline-block border-b-2 border-gray-900 pb-1 mb-1 min-w-[160px] text-center">
                  <span className="text-xs font-bold text-emerald-800 italic">{formatDoctorName(doctor?.full_name)}</span>
                </div>
                <p className="text-[11px] font-bold text-gray-900">Authorized Digital Signature</p>
                <p className="text-[9px] text-gray-500">Reg: {doctor?.council_registration_number || 'Registered Medical Practitioner'}</p>
              </div>
            </div>
          </div>

          <div className="border-t border-gray-200 pt-2 flex justify-between items-center text-[9px] text-gray-400">
            <span>Generated via OzoSarthi Digital Health Platform • ozosarthi.online</span>
            {CARE_MEDICINES_ENABLED && <span>1-Click Medicine Delivery: ozosarthi.online/care/order-medicines</span>}
          </div>
        </div>,
        document.body
      )}

      {/* PRINT PORTAL 2: PRINTABLE APPOINTMENT TOKEN SLIP */}
      {printMode === 'token' && typeof document !== 'undefined' && createPortal(
        <div id="print-token-container" className="hidden print:block bg-white text-gray-900 p-8 font-sans max-w-[800px] mx-auto">
          <div className="flex justify-between items-center border-b-2 border-emerald-700 pb-4 mb-6">
            <div>
              <h2 className="text-2xl font-black text-emerald-900 tracking-tight">OzoSarthi OPD TOKEN SLIP</h2>
              <p className="text-xs text-gray-500 font-semibold uppercase">Appointment &amp; Clinic Queue Pass</p>
            </div>
            <div className="text-right">
              <span className="text-3xl font-black text-emerald-800 bg-emerald-50 border-2 border-emerald-600 px-4 py-1.5 rounded-xl inline-block">
                TOKEN #{appointment.token_number || '1'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-200 mb-6 text-xs">
            <div>
              <span className="text-gray-500 block uppercase font-bold text-[10px]">Doctor / Specialist</span>
              <strong className="text-gray-900 text-sm">{formatDoctorName(doctor?.full_name, 'Specialist')}</strong>
              <p className="text-gray-600 mt-0.5 capitalize">{doctor?.specialty_slug?.replace(/_/g, ' ')}</p>
              <p className="text-gray-600 font-mono text-[11px]">Reg: {doctor?.council_registration_number || 'RMP Verified'}</p>
            </div>

            <div>
              <span className="text-gray-500 block uppercase font-bold text-[10px]">Clinic &amp; Location</span>
              <strong className="text-gray-900">{doctor?.clinic_name || 'OzoSarthi Partner Clinic'}</strong>
              <p className="text-gray-600 mt-0.5">{doctor?.clinic_address || 'Aurangabad, Bihar'}</p>
            </div>

            <div>
              <span className="text-gray-500 block uppercase font-bold text-[10px]">Patient Name</span>
              <strong className="text-gray-900 text-sm">{appointment.patient_name}</strong>
              {appointment.patient_age && <span className="text-gray-600"> ({appointment.patient_age} Yrs, {appointment.patient_gender || 'Male'})</span>}
            </div>

            <div>
              <span className="text-gray-500 block uppercase font-bold text-[10px]">Consultation Session</span>
              <strong className="text-emerald-800 text-sm">{appointment.appointment_date}</strong>
              <p className="text-emerald-700 font-bold">{appointment.time_slot}</p>
            </div>

            <div>
              <span className="text-gray-500 block uppercase font-bold text-[10px]">Consultation Fee</span>
              <strong className="text-gray-900 text-sm">₹{Number(appointment.consultation_fee || 500).toLocaleString('en-IN')}</strong>
              <span className="text-gray-500 ml-1">({formatPaymentLabel(appointment.payment_status)})</span>
            </div>

            <div>
              <span className="text-gray-500 block uppercase font-bold text-[10px]">Booking Reference</span>
              <strong className="text-gray-900 font-mono text-sm">{appointment.appointment_number}</strong>
            </div>
          </div>

          <div className="border border-emerald-200 bg-emerald-50/50 rounded-xl p-4 mb-6 text-xs text-gray-700">
            <h4 className="font-bold text-emerald-900 mb-1.5 uppercase text-[11px]">OPD Instructions for Patient:</h4>
            <ul className="list-disc list-inside space-y-1 text-gray-600">
              <li>Please be ready during your chosen OPD session: <strong>{appointment.time_slot}</strong> (patients are seen in serial Queue Token order).</li>
              <li>Present this token slip or show Queue Token <strong>#{appointment.token_number}</strong> at the clinic reception / video call.</li>
              <li>Digital prescription (Rx) will be available in your OzoSarthi account immediately after consultation.</li>
            </ul>
          </div>

          <div className="border-t border-gray-200 pt-3 flex justify-between items-center text-[10px] text-gray-400">
            <span>OzoSarthi Digital Health Platform • Direct Clinic Tokens</span>
            <span>Helpline: {carePhone} • ozosarthi.online</span>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}
