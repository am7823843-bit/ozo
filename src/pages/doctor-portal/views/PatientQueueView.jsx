import React, { useMemo, useState } from 'react'
import {
  Users,
  Video,
  FileText,
  CheckCircle,
  X,
  Paperclip,
  Phone,
  Clock,
  Search,
  Calendar,
  Eye,
  ExternalLink,
  Volume2,
  Loader2,
  CheckCircle2,
  StickyNote
} from 'lucide-react'
import { getTodayISTDate } from '../../../utils/doctorSchedule'
import { getRecordingPlaybackUrl } from '../../../utils/careVault'
import { formatINR, roundMoney, calcCommissionSplit } from '../../../utils/careFormatters'
import { isOnlinePaymentPending } from '../../../utils/careAppointmentUtils'
import toast from 'react-hot-toast'

export default function PatientQueueView({
  appointments,
  platformCommissionPct = 0,
  activeQueueFilter,
  setActiveQueueFilter,
  searchQuery,
  setSearchQuery,
  onUpdateStatus,
  onStartTeleconsult,
  onOpenRxModal,
  onMarkClinicCollected,
  onViewIssuedRx
}) {
  const todayStr = getTodayISTDate()
  const [dateScope, setDateScope] = useState('all') // 'today' | 'upcoming' | 'past' | 'all' | 'custom'
  const [customDate, setCustomDate] = useState('')
  const [previewAttachmentsApt, setPreviewAttachmentsApt] = useState(null)
  const [activeDocPreview, setActiveDocPreview] = useState(null)
  const [loadingAudioId, setLoadingAudioId] = useState(null)
  const [playingAudioUrl, setPlayingAudioUrl] = useState(null)
  const [playingAptLabel, setPlayingAptLabel] = useState('')
  const [collectingId, setCollectingId] = useState(null)

  const dateScopedAppointments = useMemo(() => {
    return appointments.filter((apt) => {
      const aptDate = (apt.appointment_date || apt.created_at || '').slice(0, 10)
      if (dateScope === 'today') return aptDate === todayStr
      if (dateScope === 'upcoming') return aptDate > todayStr
      if (dateScope === 'past') return aptDate < todayStr
      if (dateScope === 'custom' && customDate) return aptDate === customDate
      return true
    })
  }, [appointments, dateScope, customDate, todayStr])

  const counts = {
    all: dateScopedAppointments.length,
    booked: dateScopedAppointments.filter(a => a.status === 'booked').length,
    in_consultation: dateScopedAppointments.filter(a => a.status === 'in_consultation').length,
    completed: dateScopedAppointments.filter(a => a.status === 'completed').length,
    cancelled: dateScopedAppointments.filter(a => a.status === 'cancelled').length
  }

  const filteredQueue = dateScopedAppointments.filter((apt) => {
    const matchesFilter = activeQueueFilter === 'all' || apt.status === activeQueueFilter
    if (!matchesFilter) return false
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return (
      apt.patient_name?.toLowerCase().includes(q) ||
      apt.patient_phone?.toLowerCase().includes(q) ||
      apt.appointment_number?.toLowerCase().includes(q) ||
      String(apt.token_number || '').includes(q) ||
      (apt.symptoms || apt.symptoms_description || '').toLowerCase().includes(q)
    )
  })

  const handlePlayAudio = async (apt) => {
    setLoadingAudioId(apt.id)
    try {
      const url = await getRecordingPlaybackUrl(apt)
      setPlayingAudioUrl(url)
      setPlayingAptLabel(`${apt.patient_name} (Token #${apt.token_number})`)
    } catch (err) {
      toast.error(err.message || 'Could not load consultation audio')
    } finally {
      setLoadingAudioId(null)
    }
  }

  const handleCollectCash = async (aptId) => {
    if (!onMarkClinicCollected) return
    setCollectingId(aptId)
    await onMarkClinicCollected(aptId)
    setCollectingId(null)
  }

  return (
    <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/5 p-5 sm:p-6 shadow-sm space-y-5">
      {/* Date Scope Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gray-100 dark:border-white/5">
        <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm">
          <span className="text-xs font-black uppercase tracking-wider text-gray-400 mr-1 flex items-center gap-1">
            <Calendar size={13} /> Date:
          </span>
          {[
            { id: 'all', label: 'All Dates' },
            { id: 'today', label: 'Today' },
            { id: 'upcoming', label: 'Upcoming' },
            { id: 'past', label: 'Past' }
          ].map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                setDateScope(d.id)
                setCustomDate('')
              }}
              className={`px-3 py-1.5 rounded-xl font-bold cursor-pointer transition-colors ${
                dateScope === d.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-white/10'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={customDate}
            onChange={(e) => {
              const v = e.target.value
              setCustomDate(v)
              setDateScope(v ? 'custom' : 'all')
            }}
            className="px-3 py-1.5 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-xs sm:text-sm font-semibold text-gray-800 dark:text-white"
            aria-label="Filter by exact date"
          />
          {customDate && (
            <button
              type="button"
              onClick={() => {
                setCustomDate('')
                setDateScope('all')
              }}
              className="text-xs font-bold text-gray-500 hover:text-rose-500 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Inline Audio Player Bar */}
      {playingAudioUrl && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-900 dark:text-emerald-200">
            <Volume2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Playing Audio: {playingAptLabel}</span>
          </div>
          <div className="flex items-center gap-2 flex-1 sm:max-w-md">
            <audio src={playingAudioUrl} controls autoPlay className="w-full h-9" />
            <button
              type="button"
              onClick={() => setPlayingAudioUrl(null)}
              className="p-1.5 rounded-lg text-gray-500 hover:text-rose-500 cursor-pointer"
              title="Close audio player"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Top Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-white/5">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {[
            { id: 'all', label: 'All' },
            { id: 'booked', label: 'Booked' },
            { id: 'in_consultation', label: 'In Consultation' },
            { id: 'completed', label: 'Completed' },
            { id: 'cancelled', label: 'Cancelled' }
          ].map((filter) => (
            <button
              key={filter.id}
              type="button"
              onClick={() => setActiveQueueFilter(filter.id)}
              className={`px-3.5 py-2 rounded-xl font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeQueueFilter === filter.id
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm'
                  : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              <span>{filter.label}</span>
              <span className={`px-2 py-0.5 rounded-full text-xs font-black ${
                activeQueueFilter === filter.id
                  ? 'bg-white/20 text-white'
                  : 'bg-gray-200 dark:bg-white/10 text-gray-700 dark:text-gray-300'
              }`}>
                {counts[filter.id]}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-72">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patient, token, phone..."
              className="w-full pl-10 pr-3.5 py-2.5 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl text-sm font-semibold text-gray-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>
        </div>
      </div>

      {/* Patients List */}
      {filteredQueue.length === 0 ? (
        <div className="py-16 text-center">
          <Users className="w-12 h-12 mx-auto mb-3 text-gray-300 dark:text-gray-600" />
          <p className="text-base font-bold text-gray-700 dark:text-gray-300">No patients found in this queue</p>
          <p className="text-sm text-gray-400 mt-1">
            {searchQuery ? 'Try clearing your search filter.' : 'Try changing the Date scope above or wait for new patient bookings.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredQueue.map((apt) => {
            const isTeleconsult = apt.consultation_type === 'teleconsult' || apt.consultation_mode === 'teleconsult'
            const rawFee = Number(apt.consultation_fee || apt.fee_amount || 0)
            const commPct = Number(platformCommissionPct || 0)
            const isOnlineOrder = apt.payment_status === 'paid' || apt.payment_method === 'razorpay' || apt.payment_method === 'cashfree'
            const displayNetFee = apt.payment_status === 'paid'
              ? (apt.doctor_net_amount != null
                  ? roundMoney(apt.doctor_net_amount)
                  : calcCommissionSplit(rawFee, commPct).doctorNet)
              : isOnlineOrder
                ? calcCommissionSplit(rawFee, commPct).doctorNet
                : roundMoney(rawFee)
            const attachments = Array.isArray(apt.attachments) ? apt.attachments : []
            const linkedRx = Array.isArray(apt.care_prescriptions) ? apt.care_prescriptions[0] : null
            const isOnlinePaid = apt.payment_status === 'paid'
            const isCollectedCash = apt.payment_status === 'collected_at_clinic'
            const paymentPending = isOnlinePaymentPending(apt)

            return (
              <div
                key={apt.id}
                className="p-4 sm:p-5 rounded-2xl bg-gray-50/70 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-all hover:border-emerald-500/30"
              >
                <div className="flex items-start sm:items-center gap-4">
                  {/* Token Badge */}
                  <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex flex-col items-center justify-center shrink-0">
                    <span className="text-[11px] uppercase font-bold tracking-wider">Token</span>
                    <span className="text-xl font-black leading-none">#{apt.token_number}</span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-black text-gray-900 dark:text-white">{apt.patient_name}</h4>
                      {apt.patient_age && (
                        <span className="text-sm text-gray-500 dark:text-gray-400">
                          ({apt.patient_age} yrs{apt.patient_gender ? `, ${apt.patient_gender}` : ''})
                        </span>
                      )}
                      {apt.patient_phone && (
                        <a
                          href={`tel:${apt.patient_phone}`}
                          className="inline-flex items-center gap-1 text-sm font-mono text-gray-500 dark:text-gray-400 hover:text-emerald-600"
                        >
                          <Phone size={13} /> {apt.patient_phone}
                        </a>
                      )}
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-black uppercase ${
                        apt.status === 'completed'
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : apt.status === 'in_consultation'
                          ? 'bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300'
                          : apt.status === 'cancelled'
                          ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                          : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      }`}>
                        {apt.status?.replace('_', ' ')}
                      </span>
                    </div>

                    <p className="text-sm text-gray-600 dark:text-gray-300">
                      <strong className="text-gray-800 dark:text-gray-200">Symptoms:</strong> {apt.symptoms || apt.symptoms_description || 'General Checkup'}
                    </p>

                    {apt.doctor_notes && (
                      <p className="text-xs text-sky-700 dark:text-sky-300 flex items-center gap-1 font-medium">
                        <StickyNote size={12} /> <strong>Private Note:</strong> {apt.doctor_notes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-gray-500 dark:text-gray-400 pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={14} /> {apt.appointment_date || todayStr} • {apt.time_slot || apt.slot_time || 'Slot N/A'}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-md bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 font-semibold">
                        {isTeleconsult ? '📹 Video Teleconsult' : '🏥 In-Clinic OPD'}
                      </span>
                      {displayNetFee > 0 && (
                        <span className={`px-2.5 py-0.5 rounded-md font-bold inline-flex items-center gap-1 ${
                          isOnlinePaid
                            ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                            : isCollectedCash
                            ? 'bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400'
                            : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400'
                        }`}>
                          {formatINR(displayNetFee)} Net • {isOnlinePaid ? 'Online Paid' : isOnlineOrder ? 'Online Pending' : isCollectedCash ? 'Cash Collected' : 'Pay at Clinic'}
                        </span>
                      )}
                      {attachments.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewAttachmentsApt(apt)
                            setActiveDocPreview(attachments[0])
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-500/10 hover:bg-sky-100 dark:hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/25 text-xs font-bold cursor-pointer transition-colors"
                        >
                          <Paperclip className="w-3.5 h-3.5" /> View {attachments.length} Report{attachments.length > 1 ? 's' : ''}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Action Controls */}
                <div className="flex flex-wrap items-center gap-2 self-end lg:self-center">
                  {apt.payment_status === 'pay_at_clinic' && apt.status !== 'cancelled' && onMarkClinicCollected && (
                    <button
                      type="button"
                      disabled={collectingId === apt.id}
                      onClick={() => handleCollectCash(apt.id)}
                      className="px-3 py-2 rounded-xl bg-sky-50 dark:bg-sky-500/10 hover:bg-sky-100 dark:hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/25 text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {collectingId === apt.id ? 'Saving...' : 'Cash Collected'}
                    </button>
                  )}

                  {paymentPending && (apt.status === 'booked' || apt.status === 'in_consultation') && (
                    <span className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/25 text-xs font-bold">
                      Awaiting Patient Payment
                    </span>
                  )}

                  {isTeleconsult && !paymentPending && (apt.status === 'booked' || apt.status === 'in_consultation') && (
                    <button
                      type="button"
                      onClick={() => onStartTeleconsult(apt)}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white text-sm font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <Video className="w-4 h-4" /> Start Video Call
                    </button>
                  )}

                  {!isTeleconsult && !paymentPending && apt.status === 'booked' && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(apt.id, 'in_consultation')}
                      className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold shadow-sm cursor-pointer"
                    >
                      Call Patient Inside
                    </button>
                  )}

                  {!paymentPending && (apt.status === 'in_consultation' || (!isTeleconsult && apt.status === 'booked')) && (
                    <button
                      type="button"
                      onClick={() => onOpenRxModal(apt)}
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <FileText className="w-4 h-4" /> Write Rx &amp; Complete
                    </button>
                  )}

                  {apt.status === 'completed' && (
                    <>
                      {linkedRx && onViewIssuedRx && (
                        <button
                          type="button"
                          onClick={() => onViewIssuedRx(linkedRx)}
                          className="px-3.5 py-2 rounded-xl bg-teal-50 dark:bg-teal-500/10 hover:bg-teal-100 dark:hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-500/25 text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" /> View Rx
                        </button>
                      )}
                      <span className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-sm font-bold flex items-center gap-1.5 border border-emerald-200 dark:border-emerald-500/20">
                        <CheckCircle className="w-4 h-4" /> Completed
                      </span>
                    </>
                  )}

                  {apt.recording_path && (
                    <button
                      type="button"
                      disabled={loadingAudioId === apt.id}
                      onClick={() => handlePlayAudio(apt)}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 hover:border-emerald-500/40 text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      title="Listen to consultation recording"
                    >
                      {loadingAudioId === apt.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-500" />}
                      Audio
                    </button>
                  )}

                  {apt.status !== 'completed' && apt.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(apt.id, 'cancelled')}
                      className="p-2 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-400 hover:text-rose-500 hover:border-rose-300 transition-colors cursor-pointer"
                      title="Mark No Show / Cancel"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Patient Reports Viewer Modal */}
      {previewAttachmentsApt && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#141416] rounded-3xl max-w-3xl w-full border border-gray-200 dark:border-white/10 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-4 border-b border-gray-100 dark:border-white/10 flex items-center justify-between">
              <div>
                <h4 className="font-black text-gray-900 dark:text-white text-base">
                  Patient Uploaded Reports • {previewAttachmentsApt.patient_name}
                </h4>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Token #{previewAttachmentsApt.token_number} • {(previewAttachmentsApt.attachments || []).length} file(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPreviewAttachmentsApt(null)
                  setActiveDocPreview(null)
                }}
                className="p-1.5 rounded-xl text-gray-500 hover:text-gray-900 dark:hover:text-white cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-4 flex flex-wrap gap-2 border-b border-gray-100 dark:border-white/10 bg-gray-50 dark:bg-white/[0.02]">
              {(previewAttachmentsApt.attachments || []).map((doc, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveDocPreview(doc)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                    activeDocPreview?.url === doc.url
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-200'
                  }`}
                >
                  {doc.name || `Report ${idx + 1}`}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-auto p-4 bg-gray-100 dark:bg-black/40 flex flex-col items-center justify-center min-h-[320px]">
              {activeDocPreview && (
                (activeDocPreview.file_type?.includes('pdf') || activeDocPreview.name?.toLowerCase().endsWith('.pdf')) ? (
                  <iframe
                    src={activeDocPreview.url}
                    title={activeDocPreview.name}
                    className="w-full h-[55vh] rounded-xl border border-gray-200 dark:border-white/10 bg-white"
                  />
                ) : (
                  <img
                    src={activeDocPreview.url}
                    alt={activeDocPreview.name}
                    className="max-h-[60vh] w-auto rounded-xl object-contain shadow-lg"
                  />
                )
              )}
            </div>

            {activeDocPreview && (
              <div className="p-3.5 border-t border-gray-100 dark:border-white/10 flex justify-between items-center text-xs">
                <span className="font-semibold text-gray-600 dark:text-gray-300 truncate">{activeDocPreview.name}</span>
                <a
                  href={activeDocPreview.url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5"
                >
                  <ExternalLink size={13} /> Open Original
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}