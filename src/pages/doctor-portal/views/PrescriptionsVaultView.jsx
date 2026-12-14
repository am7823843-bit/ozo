import React from 'react'
import { FileText, Search, Calendar, Pill } from 'lucide-react'

export default function PrescriptionsVaultView({
  issuedPrescriptions,
  searchQuery,
  setSearchQuery
}) {
  const filteredRx = issuedPrescriptions.filter((rx) => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    const medsMatch = rx.medicines?.some(m => m.name?.toLowerCase().includes(q))
    return (
      rx.patient_name?.toLowerCase().includes(q) ||
      rx.diagnosis?.toLowerCase().includes(q) ||
      medsMatch
    )
  })

  return (
    <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/5 p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-white/5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <FileText size={18} />
          </div>
          <div>
            <h3 className="text-lg font-black text-gray-900 dark:text-white">
              Issued Digital Prescriptions ({issuedPrescriptions.length})
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Verified clinical Rx records shared with patients
            </p>
          </div>
        </div>

        <div className="relative sm:w-72">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search patient, diagnosis, Rx..."
            className="w-full pl-10 pr-3.5 py-2.5 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl text-sm font-semibold text-gray-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          />
        </div>
      </div>

      {filteredRx.length === 0 ? (
        <div className="py-16 text-center">
          <FileText className="w-12 h-12 mx-auto mb-3 text-gray-300 dark:text-gray-600" />
          <p className="text-base font-bold text-gray-700 dark:text-gray-300">No prescriptions issued yet</p>
          <p className="text-sm text-gray-400 mt-1">Issued prescriptions from OPD or video calls appear here automatically.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredRx.map((rx) => (
            <div
              key={rx.id}
              className="p-5 rounded-2xl bg-gray-50/70 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 space-y-3.5 text-sm"
            >
              <div className="flex justify-between items-start gap-2">
                <div>
                  <span className="font-black text-gray-900 dark:text-white text-base">{rx.patient_name}</span>
                  <p className="text-emerald-600 dark:text-emerald-400 font-bold mt-0.5">
                    Diagnosis: {rx.diagnosis}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-500 dark:text-gray-400 flex items-center gap-1 shrink-0">
                  <Calendar size={12} /> {new Date(rx.created_at).toLocaleDateString('en-IN')}
                </span>
              </div>

              <div className="bg-white dark:bg-[#0d0d0d] p-3.5 rounded-xl border border-gray-200/70 dark:border-white/5 space-y-2">
                <span className="text-xs font-black text-gray-400 uppercase tracking-wider flex items-center gap-1">
                  <Pill size={12} className="text-emerald-500" /> Prescribed Medicines
                </span>
                {rx.medicines?.map((m, idx) => (
                  <div key={idx} className="flex justify-between items-center gap-2 text-sm text-gray-700 dark:text-gray-300 py-1 border-b last:border-b-0 border-gray-100 dark:border-white/5">
                    <span className="font-semibold">{m.name}</span>
                    <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold shrink-0">
                      {m.dosage} ({m.duration})
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                <span><strong>Advice:</strong> {rx.general_advice || 'Follow general clinical advice'}</span>
                {rx.follow_up_date && (
                  <span className="px-2.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold">
                    Follow-up: {rx.follow_up_date}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
