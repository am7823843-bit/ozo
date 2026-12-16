import React, { useState } from 'react'
import { FileText, X, Plus, Sparkles, Activity, FlaskConical } from 'lucide-react'
import { getTodayISTDate } from '../../../utils/doctorSchedule'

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
  'As directed'
]

const COMMON_MEDICINES = [
  'Paracetamol 650mg (Dolo 650)',
  'Azithromycin 500mg',
  'Amoxycillin + Clavulanate 625mg',
  'Pantoprazole 40mg',
  'Pantoprazole + Domperidone',
  'Cetirizine 10mg',
  'Levocetirizine 5mg + Montelukast 10mg',
  'Aceclofenac 100mg + Paracetamol 325mg',
  'Metformin 500mg SR',
  'Amlodipine 5mg',
  'Telmisartan 40mg',
  'Atorvastatin 10mg',
  'ORS Sachet (Electral)',
  'Vitamin D3 60,000 IU',
  'B-Complex + Zinc'
]

const QUICK_RX_TEMPLATES = [
  {
    label: 'Viral Fever',
    diagnosis: 'Acute Viral Pyrexia',
    medicines: [
      { name: 'Paracetamol 650mg (Dolo 650)', dosage: '1-0-1', duration: '3 Days', instructions: 'After food' },
      { name: 'Pantoprazole 40mg', dosage: '1-0-0', duration: '5 Days', instructions: 'Before food' }
    ],
    advice: 'Adequate rest, plenty of warm fluids, tepid sponging if fever > 101°F.'
  },
  {
    label: 'Acidity / GERD',
    diagnosis: 'Acute Gastritis / GERD',
    medicines: [
      { name: 'Pantoprazole + Domperidone', dosage: '1-0-0', duration: '10 Days', instructions: 'Before food' },
      { name: 'Sucralfate Suspension 10ml', dosage: '1-0-1', duration: '7 Days', instructions: 'Before food' }
    ],
    advice: 'Avoid spicy, oily foods, tea/coffee on empty stomach, and late-night meals.'
  },
  {
    label: 'Cold / URI',
    diagnosis: 'Acute Upper Respiratory Tract Infection',
    medicines: [
      { name: 'Levocetirizine 5mg + Montelukast 10mg', dosage: '0-0-1', duration: '5 Days', instructions: 'After food' },
      { name: 'Paracetamol 650mg (Dolo 650)', dosage: 'SOS', duration: '3 Days', instructions: 'After food' }
    ],
    advice: 'Steam inhalation twice daily, warm saline gargles, avoid cold drinks.'
  }
]

const COMMON_INVESTIGATIONS = ['CBC', 'CRP', 'LFT', 'KFT', 'RBS / HbA1c', 'Urine R/M', 'ECG', 'Chest X-Ray']

export default function WriteRxModal({
  appointment,
  editingRx = null,
  rxDiagnosis,
  setRxDiagnosis,
  rxMedicines,
  onAddMedicineRow,
  onMedicineChange,
  onRemoveMedicineRow,
  onApplyTemplate,
  rxVitals,
  setRxVitals,
  rxInvestigations,
  setRxInvestigations,
  rxAdvice,
  setRxAdvice,
  rxFollowUpDate,
  setRxFollowUpDate,
  isSubmittingRx,
  onClose,
  onSubmit
}) {
  const [customTestInput, setCustomTestInput] = useState('')
  if (!appointment) return null

  const toggleInvestigation = (testName) => {
    const list = Array.isArray(rxInvestigations) ? rxInvestigations : []
    if (list.includes(testName)) {
      setRxInvestigations(list.filter((t) => t !== testName))
    } else {
      setRxInvestigations([...list, testName])
    }
  }

  const handleAddCustomTest = () => {
    const clean = customTestInput.trim()
    if (!clean) return
    const list = Array.isArray(rxInvestigations) ? rxInvestigations : []
    if (!list.includes(clean)) {
      setRxInvestigations([...list, clean])
    }
    setCustomTestInput('')
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#141416] rounded-3xl max-w-3xl w-full border border-gray-200 dark:border-white/10 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-gray-100 dark:border-white/5 flex items-center justify-between bg-gray-50 dark:bg-white/[0.02]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <h3 className="font-black text-gray-900 dark:text-white text-base sm:text-lg">
              {editingRx ? 'Amend Prescription' : 'Write Digital Prescription'} • Token #{appointment.token_number || '-'}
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

          {/* Quick Templates */}
          {!editingRx && onApplyTemplate && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400 flex items-center gap-1">
                <Sparkles size={13} className="text-emerald-500" /> Quick Presets:
              </span>
              {QUICK_RX_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => onApplyTemplate(tpl)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/25 text-xs font-bold cursor-pointer"
                >
                  + {tpl.label}
                </button>
              ))}
            </div>
          )}

          {/* Vitals */}
          {setRxVitals && (
            <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 space-y-2">
              <span className="text-xs font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                <Activity size={13} className="text-emerald-500" /> Vitals (Optional)
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[
                  { key: 'bp', label: 'BP (mmHg)', ph: '120/80' },
                  { key: 'pulse', label: 'Pulse (bpm)', ph: '76' },
                  { key: 'temp', label: 'Temp (°F)', ph: '98.6' },
                  { key: 'spo2', label: 'SpO2 (%)', ph: '99' },
                  { key: 'weight', label: 'Weight (kg)', ph: '68' }
                ].map((v) => (
                  <div key={v.key}>
                    <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 block mb-1">{v.label}</label>
                    <input
                      type="text"
                      placeholder={v.ph}
                      value={rxVitals?.[v.key] || ''}
                      onChange={(e) => setRxVitals((prev) => ({ ...(prev || {}), [v.key]: e.target.value }))}
                      className="w-full bg-white dark:bg-[#0d0d0d] border border-gray-200 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm font-mono text-gray-900 dark:text-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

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
                ℞ Prescribed Medicines (Dosage, Duration &amp; Timing)
              </label>
              <button
                type="button"
                onClick={onAddMedicineRow}
                className="text-emerald-600 dark:text-emerald-400 hover:underline font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Medicine
              </button>
            </div>

            <datalist id="ozo-common-medicines">
              {COMMON_MEDICINES.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>

            <div className="space-y-2.5">
              {rxMedicines.map((med, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200 dark:border-white/10 grid grid-cols-12 gap-2 items-start">
                  <div className="col-span-12 sm:col-span-5">
                    <input
                      type="text"
                      list="ozo-common-medicines"
                      placeholder="Medicine Name & Strength"
                      value={med.name}
                      onChange={(e) => onMedicineChange(idx, 'name', e.target.value)}
                      className="w-full bg-white dark:bg-[#0d0d0d] border border-gray-200 dark:border-white/10 rounded-lg px-2.5 py-2 text-gray-900 dark:text-white text-xs sm:text-sm font-semibold"
                      required
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <select
                      value={DOSAGE_PRESETS.includes(med.dosage) ? med.dosage : '__custom__'}
                      onChange={(e) => {
                        const v = e.target.value
                        onMedicineChange(idx, 'dosage', v === '__custom__' ? '' : v)
                      }}
                      className="w-full bg-white dark:bg-[#0d0d0d] border border-gray-200 dark:border-white/10 rounded-lg px-2 py-2 text-emerald-600 dark:text-emerald-400 font-mono font-bold text-xs sm:text-sm"
                    >
                      {DOSAGE_PRESETS.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                      <option value="__custom__">Custom...</option>
                    </select>
                    {!DOSAGE_PRESETS.includes(med.dosage) && (
                      <input
                        type="text"
                        placeholder="Custom dosage"
                        value={med.dosage}
                        onChange={(e) => onMedicineChange(idx, 'dosage', e.target.value)}
                        className="mt-1 w-full bg-white dark:bg-[#0d0d0d] border border-emerald-500/40 rounded-lg px-2 py-1 text-xs font-mono text-gray-900 dark:text-white"
                      />
                    )}
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <select
                      value={DURATION_PRESETS.includes(med.duration) ? med.duration : '__custom__'}
                      onChange={(e) => {
                        const v = e.target.value
                        onMedicineChange(idx, 'duration', v === '__custom__' ? '' : v)
                      }}
                      className="w-full bg-white dark:bg-[#0d0d0d] border border-gray-200 dark:border-white/10 rounded-lg px-2 py-2 text-gray-900 dark:text-white text-xs sm:text-sm"
                    >
                      {DURATION_PRESETS.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                      <option value="__custom__">Custom...</option>
                    </select>
                    {!DURATION_PRESETS.includes(med.duration) && (
                      <input
                        type="text"
                        placeholder="Duration"
                        value={med.duration}
                        onChange={(e) => onMedicineChange(idx, 'duration', e.target.value)}
                        className="mt-1 w-full bg-white dark:bg-[#0d0d0d] border border-emerald-500/40 rounded-lg px-2 py-1 text-xs text-gray-900 dark:text-white"
                      />
                    )}
                  </div>
                  <div className="col-span-3 sm:col-span-2">
                    <select
                      value={INSTRUCTION_PRESETS.includes(med.instructions) ? med.instructions : '__custom__'}
                      onChange={(e) => {
                        const v = e.target.value
                        onMedicineChange(idx, 'instructions', v === '__custom__' ? '' : v)
                      }}
                      className="w-full bg-white dark:bg-[#0d0d0d] border border-gray-200 dark:border-white/10 rounded-lg px-2 py-2 text-gray-600 dark:text-gray-300 text-xs sm:text-sm"
                    >
                      {INSTRUCTION_PRESETS.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                      <option value="__custom__">Custom...</option>
                    </select>
                    {!INSTRUCTION_PRESETS.includes(med.instructions) && (
                      <input
                        type="text"
                        placeholder="Notes"
                        value={med.instructions}
                        onChange={(e) => onMedicineChange(idx, 'instructions', e.target.value)}
                        className="mt-1 w-full bg-white dark:bg-[#0d0d0d] border border-emerald-500/40 rounded-lg px-2 py-1 text-xs text-gray-900 dark:text-white"
                      />
                    )}
                  </div>
                  <div className="col-span-1 text-right pt-1.5">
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

          {/* Lab Tests / Investigations */}
          {setRxInvestigations && (
            <div className="space-y-2">
              <label className="font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                <FlaskConical size={14} className="text-sky-500" /> Investigations / Lab Tests Advised (Optional)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {COMMON_INVESTIGATIONS.map((testName) => {
                  const selected = (rxInvestigations || []).includes(testName)
                  return (
                    <button
                      key={testName}
                      type="button"
                      onClick={() => toggleInvestigation(testName)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                        selected
                          ? 'bg-sky-600 border-sky-600 text-white'
                          : 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300'
                      }`}
                    >
                      {selected ? '✓ ' : '+ '}{testName}
                    </button>
                  )
                })}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customTestInput}
                  onChange={(e) => setCustomTestInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleAddCustomTest()
                    }
                  }}
                  placeholder="Add custom lab test (press Add)"
                  className="flex-1 bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs sm:text-sm text-gray-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTest}
                  className="px-3.5 py-2 rounded-xl bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-200 font-bold text-xs cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          )}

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
              min={getTodayISTDate()}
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
              {isSubmittingRx
                ? 'Saving & Transmitting...'
                : editingRx
                  ? 'Save Amended Prescription'
                  : 'Sign & Complete Consultation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}