import React from 'react'
import {
  Users,
  CheckCircle2,
  IndianRupee,
  ShieldCheck,
  Video,
  FileText,
  Clock,
  ArrowRight,
  Stethoscope,
  Phone,
  Calendar,
  TrendingUp
} from 'lucide-react'
import { buildSessionsForDoctor, getTodayISTDate } from '../../../utils/doctorSchedule'
import { formatINR, calcCommissionSplit } from '../../../utils/careFormatters'
import { isOnlinePaymentPending } from '../../../utils/careAppointmentUtils'

export default function DoctorOverviewView({
  doctor,
  allowClinic = true,
  platformCommissionPct = 0,
  appointments,
  issuedPrescriptions,
  todayRevenue,
  totalRevenue,
  onNavigateTab,
  onCallPatient,
  onStartTeleconsult,
  onOpenRxModal
}) {
  const todayStr = getTodayISTDate()
  const scheduleSummary = buildSessionsForDoctor(doctor, allowClinic ? 'clinic_visit' : 'teleconsult')
  const activeQueue = appointments.filter(a => (a.status === 'booked' || a.status === 'in_consultation') && !isOnlinePaymentPending(a))
  const bookedQueue = appointments.filter(a => a.status === 'booked' && !isOnlinePaymentPending(a))
  const inConsultation = appointments.filter(a => a.status === 'in_consultation' && !isOnlinePaymentPending(a))
  const completedAll = appointments.filter(a => a.status === 'completed')
  const completedToday = completedAll.filter(a => {
    const d = (a.appointment_date || a.created_at || '').slice(0, 10)
    return d === todayStr
  })

  const nextPatient = inConsultation[0] || bookedQueue[0] || null

  const rawVideoFee = Number(doctor?.teleconsult_fee ?? doctor?.consultation_fee ?? 0)
  const netVideoFee = calcCommissionSplit(rawVideoFee, platformCommissionPct).doctorNet

  const statCards = [
    {
      label: allowClinic ? 'Active OPD Queue' : 'Active Video Queue',
      value: activeQueue.length,
      sub: `${bookedQueue.length} waiting • ${inConsultation.length} in room`,
      icon: Users,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-50 dark:bg-emerald-500/10',
      action: () => onNavigateTab('queue')
    },
    {
      label: 'Completed Today',
      value: completedToday.length,
      sub: `${completedAll.length} total consultations`,
      icon: CheckCircle2,
      color: 'text-sky-600 dark:text-sky-400',
      bg: 'bg-sky-50 dark:bg-sky-500/10',
      action: () => onNavigateTab('history')
    },
    {
      label: "Today's Net Earnings",
      value: formatINR(todayRevenue),
      sub: `Lifetime Net ${formatINR(totalRevenue)}`,
      icon: IndianRupee,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-50 dark:bg-amber-500/10',
      action: () => onNavigateTab('earnings')
    },
    {
      label: 'Rx Issued',
      value: issuedPrescriptions.length,
      sub: allowClinic
        ? `Clinic ${formatINR(doctor?.consultation_fee ?? 0)} • Video Net ${formatINR(netVideoFee)}`
        : `Video Net ${formatINR(netVideoFee)} / consult`,
      icon: FileText,
      color: 'text-teal-600 dark:text-teal-400',
      bg: 'bg-teal-50 dark:bg-teal-500/10',
      action: () => onNavigateTab('history')
    }
  ]

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.action}
            className="bg-white dark:bg-[#141416] p-5 rounded-2xl border border-gray-200/80 dark:border-white/5 shadow-sm hover:shadow-md transition-all text-left group cursor-pointer"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`w-11 h-11 rounded-xl ${card.bg} ${card.color} flex items-center justify-center group-hover:scale-105 transition-transform`}>
                <card.icon size={22} />
              </div>
              <ArrowRight size={16} className="text-gray-300 dark:text-gray-600 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all" />
            </div>
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
              {card.label}
            </p>
            <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white mt-1.5">
              {card.value}
            </p>
            <p className="text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 mt-1.5 truncate">
              {card.sub}
            </p>
          </button>
        ))}
      </div>

      {/* Main Two-Column Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Next Patient Spotlight */}
        <div className="lg:col-span-2 bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/5 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Stethoscope size={18} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-gray-900 dark:text-white">
                    Current / Next Patient in Queue
                  </h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Quickly call patient or start teleconsultation
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('queue')}
                className="text-sm font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer shrink-0"
              >
                Full Queue <ArrowRight size={15} />
              </button>
            </div>

            {nextPatient ? (
              <div className="p-5 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex flex-col items-center justify-center shrink-0 shadow-md">
                      <span className="text-[11px] uppercase font-bold opacity-90">Token</span>
                      <span className="text-2xl font-black leading-none">#{nextPatient.token_number || 1}</span>
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-lg font-black text-gray-900 dark:text-white">
                          {nextPatient.patient_name}
                        </h4>
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-black uppercase ${
                          nextPatient.status === 'in_consultation'
                            ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        }`}>
                          {nextPatient.status === 'in_consultation' ? 'In Consultation' : 'Waiting'}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
                        {nextPatient.symptoms || nextPatient.symptoms_description || 'General Clinical Consultation'}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 mt-2 text-xs sm:text-sm font-semibold text-gray-500 dark:text-gray-400">
                        <span className="flex items-center gap-1">
                          <Clock size={14} /> {nextPatient.time_slot || nextPatient.slot_time || 'Walk-in'}
                        </span>
                        {nextPatient.patient_phone && (
                          <a href={`tel:${nextPatient.patient_phone}`} className="flex items-center gap-1 hover:text-emerald-600">
                            <Phone size={14} /> {nextPatient.patient_phone}
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-gray-200/70 dark:border-white/5">
                  {(nextPatient.consultation_type === 'teleconsult' || nextPatient.consultation_mode === 'teleconsult') ? (
                    <button
                      type="button"
                      onClick={() => onStartTeleconsult(nextPatient)}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white text-sm font-bold flex items-center gap-2 shadow-sm cursor-pointer"
                    >
                      <Video size={16} /> Start Video Consultation
                    </button>
                  ) : nextPatient.status === 'booked' ? (
                    <button
                      type="button"
                      onClick={() => onCallPatient(nextPatient.id, 'in_consultation')}
                      className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold flex items-center gap-2 shadow-sm cursor-pointer"
                    >
                      Call Patient Inside
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => onOpenRxModal(nextPatient)}
                    className="px-4 py-2.5 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 hover:border-emerald-500/40 text-gray-800 dark:text-white text-sm font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <FileText size={16} className="text-emerald-500" /> Write Digital Rx
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center rounded-2xl bg-gray-50 dark:bg-white/[0.02] border border-dashed border-gray-200 dark:border-white/10">
                <Users className="w-10 h-10 mx-auto text-gray-300 dark:text-gray-600 mb-2" />
                <p className="text-base font-bold text-gray-700 dark:text-gray-300">No active patients waiting</p>
                <p className="text-sm text-gray-400 mt-1">
                  {allowClinic
                    ? 'New OPD & teleconsultation tokens will appear here live.'
                    : 'New Video Consultation tokens will appear here live.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Clinic & Quick Actions Panel */}
        <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/5 p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h3 className="text-lg font-black text-gray-900 dark:text-white">Practice Summary</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400">Verification &amp; clinical setup</p>
            </div>
          </div>

          <div className="space-y-3 text-sm">
            <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5 flex items-center justify-between gap-2">
              <span className="text-gray-500 dark:text-gray-400 font-semibold">RMP Status</span>
              <span className="font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <ShieldCheck size={15} /> {doctor?.is_verified ? 'Verified RMP' : 'Pending'}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5 flex items-center justify-between gap-2">
              <span className="text-gray-500 dark:text-gray-400 font-semibold">Registration No.</span>
              <span className="font-mono font-bold text-gray-800 dark:text-white">
                {doctor?.council_registration_number || doctor?.registration_number || 'N/A'}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-500 dark:text-gray-400 font-semibold">
                  {allowClinic ? 'OPD & Video Timings' : 'Video Call Timings'}
                </span>
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  {scheduleSummary.activeDays.join(', ')}
                </span>
              </div>
              {allowClinic ? (
                <p className="text-xs sm:text-sm font-bold text-gray-800 dark:text-white">
                  {scheduleSummary.morningEnabled ? `Morning: ${scheduleSummary.morningLabel}` : 'Morning: Closed'}
                  {' • '}
                  {scheduleSummary.eveningEnabled ? `Evening: ${scheduleSummary.eveningLabel}` : 'Evening: Closed'}
                </p>
              ) : (
                <p className="text-xs sm:text-sm font-bold text-sky-600 dark:text-sky-400">
                  {!scheduleSummary.videoEnabled
                    ? 'Video Calls Off'
                    : [
                        scheduleSummary.videoMorningLabel !== 'Closed' ? scheduleSummary.videoMorningLabel : null,
                        scheduleSummary.videoEveningLabel !== 'Closed' ? scheduleSummary.videoEveningLabel : null
                      ].filter(Boolean).join(' • ') || 'Video Calls Off'}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onNavigateTab('earnings')}
              className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-sm font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <TrendingUp size={15} /> View Earnings
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('timings')}
              className="p-3 rounded-xl bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200 text-sm font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Calendar size={15} /> Edit Schedule
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
