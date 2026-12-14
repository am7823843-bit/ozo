import React from 'react'
import { FileText, X, Plus } from 'lucide-react'

export default function WriteRxModal({
  appointment,
  rxDiagnosis,
  setRxDiagnosis,
  rxMedicines,
  onAddMedicineRow,
  onMedicineChange,
  onRemoveMedicineRow,
  rxAdvice,
  setRxAdvice,
  rxFollowUpDate,
  setRxFollowUpDate,
  isSubmittingRx,
  onClose,
  onSubmit
}) {
  if (!appointment) return null

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#141416] rounded-3xl max-w-2xl w-full border border-gray-200 dark:border-white/10 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-gray-100 dark:border-white/5 flex items-center justify-between bg-gray-50 dark:bg-white/[0.02]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <h3 className="font-black text-gray-900 dark:text-white text-base sm:text-lg">
              Write Digital Prescription • Token #{appointment.token_number}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-700 dark:hover:text-white p-1.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={onSubmit} className="p-5 sm:p-6 overflow-y-auto space-y-4 text-sm">
          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/10 flex justify-between items-center gap-3">
            <div>
              <span className="text-gray-400 block text-xs uppercase font-bold">Patient</span>
              <span className="font-black text-gray-900 dark:text-white text-base">{appointment.patient_name}</span>
            </div>
            <div className="text-right">
              <span className="text-gray-400 block text-xs uppercase font-bold">Symptoms Reported</span>
              <span className="text-gray-700 dark:text-gray-300 font-semibold">{appointment.symptoms || 'General Checkup'}</span>
            </div>
          </div>

          {/* Diagnosis */}
          <div>
            <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">Clinical Diagnosis *</label>
            <input
              type="text"
              placeholder="e.g. Acute Pharyngitis, Upper Respiratory Infection"
              value={rxDiagnosis}
              onChange={(e) => setRxDiagnosis(e.target.value)}
              className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm sm:text-base text-gray-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              required
            />
          </div>

          {/* Medicines List Builder */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="font-bold text-gray-700 dark:text-gray-300">
                ℞ Prescribed Medicines (Dosage Format)
              </label>
              <button
                type="button"
                onClick={onAddMedicineRow}
                className="text-emerald-600 dark:text-emerald-400 hover:underline font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Medicine
              </button>
            </div>

            <div className="space-y-2">
              {rxMedicines.map((med, idx) => (
                <div key={idx} className="p-2.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200 dark:border-white/10 grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-12 sm:col-span-4">
                    <input
                      type="text"
                      placeholder="Medicine Name & Strength"
                      value={med.name}
                      onChange={(e) => onMedicineChange(idx, 'name', e.target.value)}
                      className="w-full bg-white dark:bg-[#0d0d0d] border border-gray-200 dark:border-white/10 rounded-lg px-2.5 py-2 text-gray-900 dark:text-white text-xs sm:text-sm font-semibold"
                      required
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-3">
                    <input
                      type="text"
                      placeholder="Dosage (1-0-1)"
                      value={med.dosage}
                      onChange={(e) => onMedicineChange(idx, 'dosage', e.target.value)}
                      className="w-full bg-white dark:bg-[#0d0d0d] border border-gray-200 dark:border-white/10 rounded-lg px-2.5 py-2 text-emerald-600 dark:text-emerald-400 font-mono font-bold text-xs sm:text-sm"
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-2">
                    <input
                      type="text"
                      placeholder="Duration"
                      value={med.duration}
                      onChange={(e) => onMedicineChange(idx, 'duration', e.target.value)}
                      className="w-full bg-white dark:bg-[#0d0d0d] border border-gray-200 dark:border-white/10 rounded-lg px-2 py-2 text-gray-900 dark:text-white text-xs sm:text-sm"
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <input
                      type="text"
                      placeholder="Instructions"
                      value={med.instructions}
                      onChange={(e) => onMedicineChange(idx, 'instructions', e.target.value)}
                      className="w-full bg-white dark:bg-[#0d0d0d] border border-gray-200 dark:border-white/10 rounded-lg px-2 py-2 text-gray-600 dark:text-gray-300 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="col-span-1 text-right">
                    <button
                      type="button"
                      onClick={() => onRemoveMedicineRow(idx)}
                      className="text-gray-400 hover:text-rose-500 p-1 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Advice */}
          <div>
            <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">Doctor Advice / Lifestyle Notes</label>
            <textarea
              rows={2}
              placeholder="e.g. Steam inhalation, drink plenty of warm water, avoid cold beverages"
              value={rxAdvice}
              onChange={(e) => setRxAdvice(e.target.value)}
              className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm sm:text-base text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>

          {/* Follow-up */}
          <div>
            <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">Follow-up Date (Optional)</label>
            <input
              type="date"
              value={rxFollowUpDate}
              min={new Date().toISOString().split('T')[0]}
              onChange={(e) => setRxFollowUpDate(e.target.value)}
              className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm sm:text-base text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>

          <div className="pt-4 border-t border-gray-100 dark:border-white/5 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 font-bold hover:bg-gray-100 dark:hover:bg-white/5 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmittingRx}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-bold shadow-md cursor-pointer disabled:opacity-60"
            >
              {isSubmittingRx ? 'Signing & Transmitting...' : 'Sign & Complete Consultation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
