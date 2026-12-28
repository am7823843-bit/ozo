import React, { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { 
  ArrowLeft, Calendar, Clock, MapPin, Stethoscope, FileText, 
  CheckCircle, ShoppingBag, Phone, Video, ChevronRight
} from 'lucide-react'
import { useCareStore } from '../../stores/careStore'
import { useAuthStore } from '../../stores/authStore'
import toast from 'react-hot-toast'
import {
  isAppointmentOver,
  isOnlinePaymentPending,
  canJoinAppointmentVideo,
  formatDoctorName,
  formatPaymentLabel
} from '../../utils/careAppointmentUtils'
import { CARE_MEDICINES_ENABLED } from '../../config/careConfig'
import SEO from '../../components/SEO'
import { getCareHomePath } from '../../config/brandConfig'

export default function MyAppointments() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const { 
    myAppointments, 
    fetchMyAppointments, 
    isLoadingAppointments,
    themeConfig, 
    applyThemeVariables 
  } = useCareStore()

  const [searchPhone, setSearchPhone] = useState(user?.phone || user?.user_metadata?.phone || '')

  useEffect(() => {
    applyThemeVariables()
    const defaultPhone = user?.phone || user?.user_metadata?.phone || ''
    if (defaultPhone) {
      fetchMyAppointments(defaultPhone)
    }
  }, [user])

  const handleSearch = (e) => {
    e.preventDefault()
    if (!searchPhone.trim()) {
      toast.error('Enter mobile number to view appointments')
      return
    }
    fetchMyAppointments(searchPhone.trim())
  }

  const openAppointmentPage = (apt, initialTab = 'details') => {
    if (!apt?.id) return
    navigate(`/care/appointments/${apt.id}`, {
      state: { appointment: apt, initialTab }
    })
  }

  const getStatusBadge = (status, apt) => {
    if (apt && isAppointmentOver(apt)) {
      if (status === 'cancelled' || status === 'canceled') {
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-400 border border-slate-200/80 dark:border-white/10">
            Cancelled
          </span>
        )
      }
      if (status === 'completed') {
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300 border border-sky-200 dark:border-sky-800/70">
            <CheckCircle className="w-3 h-3 shrink-0" />
            <span>Consultation Completed</span>
          </span>
        )
      }
      return (
        <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-400 border border-slate-200 dark:border-white/10">
          <Clock className="w-3 h-3 shrink-0" />
          <span>Slot Ended</span>
        </span>
      )
    }

    switch (status) {
      case 'booked':
        if (apt && isOnlinePaymentPending(apt)) {
          return (
            <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70">
              <Clock className="w-3 h-3 shrink-0" />
              <span>Payment Pending</span>
            </span>
          )
        }
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70">
            <Clock className="w-3 h-3 shrink-0" />
            <span>Token Confirmed</span>
          </span>
        )
      case 'in_consultation':
        return (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 animate-pulse">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span>In Consultation Now</span>
          </span>
        )
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300 border border-sky-200 dark:border-sky-800/70">
            <CheckCircle className="w-3 h-3 shrink-0" />
            <span>Consultation Completed</span>
          </span>
        )
      case 'cancelled':
      case 'canceled':
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 dark:bg-white/5 dark:text-slate-400 border border-slate-200/80 dark:border-white/10">
            Cancelled
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 dark:bg-white/5 dark:text-slate-300 capitalize">
            {status?.replace(/_/g, ' ')}
          </span>
        )
    }
  }

  return (
    <div className="min-h-screen bg-gray-50/50 dark:bg-[#0c1015] text-slate-900 dark:text-white pb-28 sm:pb-16 font-sans">
      <SEO
        title="My OPD Tokens & Appointments | OzoSarthi"
        description="Track your live OPD queue tokens, video consultations, and digital prescriptions on OzoSarthi."
        robots="noindex, nofollow"
        siteName="OzoSarthi"
      />
      {/* Top Navbar */}
      <div className="sticky top-0 z-30 bg-white/80 dark:bg-[#0c1015]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-white/10">
        <div className="max-w-5xl mx-auto px-3 xs:px-4 h-14 flex items-center justify-between gap-2">
          <Link 
            to={getCareHomePath()}
            className="flex items-center gap-1.5 xs:gap-2 text-xs xs:text-sm font-display font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" /> <span>Back to OzoSarthi</span>
          </Link>
          <div className="flex items-center gap-2 shrink-0">
            {CARE_MEDICINES_ENABLED && (
              <Link
                to="/care/order-medicines"
                className="text-xs font-display font-bold px-2.5 xs:px-3 py-1.5 rounded-xl text-white shadow-sm flex items-center gap-1.5"
                style={{ backgroundColor: themeConfig?.primary || '#059669' }}
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xs:inline">Order Medicines</span>
                <span className="xs:hidden">Medicines</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-3 xs:px-4 sm:px-6 py-5 sm:py-8">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 mb-6">
          <div>
            <h1 className="text-xl xs:text-2xl font-display font-black text-slate-900 dark:text-white flex items-center gap-2 tracking-tight">
              <Stethoscope className="w-6 h-6 sm:w-7 sm:h-7 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>My Appointments & Tokens</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Track live queue tokens, OPD status, and access digital prescriptions (Rx).
            </p>
          </div>

          {/* Phone Lookup Bar */}
          <form onSubmit={handleSearch} className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-initial">
              <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input 
                type="tel"
                placeholder="Lookup phone number..."
                value={searchPhone}
                onChange={(e) => setSearchPhone(e.target.value)}
                className="w-full sm:w-56 pl-9 pr-3 py-2.5 sm:py-2 bg-white dark:bg-black/30 border border-slate-200/90 dark:border-white/10 text-slate-900 dark:text-white rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 sm:py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold hover:opacity-90 shrink-0 cursor-pointer"
            >
              Search
            </button>
          </form>
        </div>

        {/* Content List */}
        {isLoadingAppointments ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-xs text-slate-400">Loading your consultation tokens...</p>
          </div>
        ) : myAppointments.length === 0 ? (
          <div className="bg-white dark:bg-[#121820] rounded-3xl p-10 border border-slate-200/90 dark:border-white/10 text-center max-w-md mx-auto mt-6 shadow-sm">
            <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-white/5 flex items-center justify-center mx-auto mb-4 text-slate-400">
              <Calendar className="w-8 h-8" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">No Consultations Found</h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              {searchPhone ? `No appointments booked under ${searchPhone}. Search with another number or book a new token.` : 'Enter your mobile number above to find your booked tokens.'}
            </p>
            <Link
              to="/care"
              className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-xs font-bold shadow-md"
              style={{ backgroundColor: themeConfig?.primary || '#059669' }}
            >
              Book Doctor Consultation Now
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {myAppointments.map((apt) => {
              const doctor = apt.care_doctors
              const rx = Array.isArray(apt.care_prescriptions) ? apt.care_prescriptions[0] : apt.care_prescriptions
              const isVideoConsult = apt.consultation_type === 'teleconsult' || apt.consultation_mode === 'teleconsult'
              const isPaidOnline = String(apt.payment_status || '').toLowerCase() === 'paid' || String(apt.payment_status || '').toLowerCase() === 'captured'
              const paymentPending = isOnlinePaymentPending(apt)
              const canJoinVideo = canJoinAppointmentVideo(apt)

              return (
                <div 
                  key={apt.id}
                  onClick={() => openAppointmentPage(apt, 'details')}
                  className="bg-white dark:bg-[#121820] rounded-2xl border border-slate-200/90 dark:border-white/10 shadow-xs hover:shadow-md hover:border-emerald-500/40 transition-all cursor-pointer group overflow-hidden"
                >
                  {/* Top Strip: Status Pill & Booking Reference */}
                  <div className="px-4 py-2.5 sm:px-5 bg-slate-50/80 dark:bg-white/[0.025] border-b border-slate-100 dark:border-white/5 flex flex-wrap items-center justify-between gap-2">
                    {getStatusBadge(apt.status, apt)}
                    <span className="text-[11px] font-mono font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      Ref: <span className="text-slate-700 dark:text-slate-300 font-semibold">{apt.appointment_number}</span>
                    </span>
                  </div>

                  {/* Main Card Body */}
                  <div className="p-4 sm:p-5 space-y-3.5">
                    {/* Doctor Identity & Token Row */}
                    <div className="flex items-start gap-3 sm:gap-4">
                      {/* Token Square Badge */}
                      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/90 dark:border-emerald-800/60 flex flex-col items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                        <span className="text-[8px] sm:text-[9px] font-bold uppercase tracking-wider leading-none opacity-80">Token</span>
                        <span className="text-base sm:text-lg font-black leading-tight mt-0.5">#{apt.token_number || '1'}</span>
                      </div>

                      {/* Doctor Name, Badges & Clinic */}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="text-base sm:text-lg font-display font-extrabold text-slate-900 dark:text-white leading-snug truncate">
                            {formatDoctorName(doctor?.full_name)}
                          </h2>
                          <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg shrink-0 whitespace-nowrap ${
                            isVideoConsult 
                              ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/50' 
                              : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-white/10'
                          }`}>
                            {isVideoConsult ? <Video className="w-3 h-3 shrink-0" /> : <MapPin className="w-3 h-3 shrink-0" />}
                            <span>{isVideoConsult ? 'Video' : 'OPD'}</span>
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 capitalize">
                            {doctor?.specialty_slug?.replace(/_/g, ' ') || 'General'}
                          </span>
                          {apt.patient_name && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              • Patient: <strong className="text-slate-700 dark:text-slate-200 font-semibold">{apt.patient_name}</strong>
                            </span>
                          )}
                        </div>

                        {(doctor?.clinic_name || doctor?.clinic_address) && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">
                              {[doctor?.clinic_name, doctor?.clinic_address].filter(Boolean).join(' • ')}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Schedule & Fee Info Bar */}
                    <div className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-black/25 border border-slate-100 dark:border-white/5 flex flex-col xs:flex-row xs:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                        <Calendar className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>{apt.appointment_date}</span>
                        {apt.time_slot && (
                          <span className="text-slate-500 dark:text-slate-400 font-medium">• {apt.time_slot}</span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                          ₹{Number(apt.consultation_fee || 500).toLocaleString('en-IN')}
                        </span>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
                          isPaidOnline
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                            : 'bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                        }`}>
                          {formatPaymentLabel(apt.payment_status)}
                        </span>
                      </div>
                    </div>

                    {/* Action Buttons Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5" onClick={(e) => e.stopPropagation()}>
                      {paymentPending && apt.status !== 'cancelled' && !isAppointmentOver(apt) ? (
                        <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                          Complete online payment to confirm token &amp; unlock video call
                        </span>
                      ) : <span />}
                      <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
                      {canJoinVideo && (
                        <Link
                          to={`/care/room/${apt.id}`}
                          className="flex-1 sm:flex-initial justify-center px-3.5 py-2.5 sm:py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all"
                        >
                          <Video className="w-3.5 h-3.5 animate-pulse" />
                          <span>Join Video</span>
                        </Link>
                      )}

                      {rx ? (
                        <button
                          type="button"
                          onClick={() => openAppointmentPage(apt, 'rx')}
                          className="flex-1 sm:flex-initial justify-center px-3.5 py-2.5 sm:py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-emerald-500" />
                          <span>View Rx</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => openAppointmentPage(apt, 'details')}
                        className="flex-1 sm:flex-initial justify-center px-4 py-2.5 sm:py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-bold flex items-center gap-1 hover:bg-emerald-600 dark:hover:bg-emerald-500 dark:hover:text-white transition-colors cursor-pointer shadow-xs"
                      >
                        <span>View Details</span>
                        <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
                      </button>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
