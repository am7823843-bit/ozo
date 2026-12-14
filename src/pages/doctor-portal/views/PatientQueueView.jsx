import React from 'react'
import {
  Users,
  Video,
  FileText,
  CheckCircle,
  X,
  Paperclip,
  Phone,
  Clock,
  Search
} from 'lucide-react'

export default function PatientQueueView({
  appointments,
  activeQueueFilter,
  setActiveQueueFilter,
  searchQuery,
  setSearchQuery,
  onUpdateStatus,
  onStartTeleconsult,
  onOpenRxModal
}) {
  const counts = {
    all: appointments.length,
    booked: appointments.filter(a => a.status === 'booked').length,
    in_consultation: appointments.filter(a => a.status === 'in_consultation').length,
    completed: appointments.filter(a => a.status === 'completed').length,
    cancelled: appointments.filter(a => a.status === 'cancelled').length
  }

  const filteredQueue = appointments.filter((apt) => {
    const matchesFilter = activeQueueFilter === 'all' || apt.status === activeQueueFilter
    if (!matchesFilter) return false
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return (
      apt.patient_name?.toLowerCase().includes(q) ||
      apt.patient_phone?.toLowerCase().includes(q) ||
      String(apt.token_number || '').includes(q) ||
      (apt.symptoms || apt.symptoms_description || '').toLowerCase().includes(q)
    )
  })

  return (
    <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/5 p-5 sm:p-6 shadow-sm space-y-5">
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
            {searchQuery ? 'Try clearing your search filter.' : 'New appointments booked by patients will appear here automatically every 15s.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredQueue.map((apt) => {
            const isTeleconsult = apt.consultation_type === 'teleconsult' || apt.consultation_mode === 'teleconsult'
            const fee = apt.consultation_fee || apt.fee_amount || 0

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

                    <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm text-gray-500 dark:text-gray-400 pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={14} /> {apt.appointment_date || 'Today'} • {apt.time_slot || apt.slot_time || 'Slot N/A'}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-md bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 font-semibold">
                        {isTeleconsult ? '📹 Video Teleconsult' : '🏥 In-Clinic OPD'}
                      </span>
                      {fee > 0 && (
                        <span className="px-2.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold">
                          ₹{fee}
                        </span>
                      )}
                      {apt.attachments && apt.attachments.length > 0 && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-500/20 text-xs font-bold">
                          <Paperclip className="w-3.5 h-3.5" /> {apt.attachments.length} Reports
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Action Controls */}
                <div className="flex flex-wrap items-center gap-2 self-end lg:self-center">
                  {isTeleconsult && (apt.status === 'booked' || apt.status === 'in_consultation') && (
                    <button
                      type="button"
                      onClick={() => onStartTeleconsult(apt)}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white text-sm font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <Video className="w-4 h-4" /> Start Video Call
                    </button>
                  )}

                  {!isTeleconsult && apt.status === 'booked' && (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(apt.id, 'in_consultation')}
                      className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold shadow-sm cursor-pointer"
                    >
                      Call Patient Inside
                    </button>
                  )}

                  {apt.status === 'in_consultation' && (
                    <button
                      type="button"
                      onClick={() => onOpenRxModal(apt)}
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <FileText className="w-4 h-4" /> Write Rx &amp; Complete
                    </button>
                  )}

                  {apt.status === 'completed' && (
                    <span className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-sm font-bold flex items-center gap-1.5 border border-emerald-200 dark:border-emerald-500/20">
                      <CheckCircle className="w-4 h-4" /> Completed
                    </span>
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
    </div>
  )
}
