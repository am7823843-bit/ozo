import React, { useState } from 'react'
import { createPortal } from 'react-dom'
import QRCode from 'react-qr-code'
import { FileText, Search, Calendar, Pill, Printer, Edit2, Share2, Activity, FlaskConical } from 'lucide-react'
import { hasActiveReceptionSubscription } from '../../../utils/receptionSubscription'
import toast from 'react-hot-toast'

export default function PrescriptionsVaultView({
  doctor,
  issuedPrescriptions,
  searchQuery,
  setSearchQuery,
  onAmendRx
}) {
  const [printingRx, setPrintingRx] = useState(null)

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

  const handlePrintRx = (rx) => {
    setPrintingRx(rx)
    document.body.classList.add('hide-root-on-print')
    setTimeout(() => {
      window.print()
      setTimeout(() => {
        document.body.classList.remove('hide-root-on-print')
      }, 500)
    }, 100)
  }

  const handleShareRx = (rx) => {
    const medsText = (rx.medicines || [])
      .map((m, i) => `${i + 1}. ${m.name} — ${m.dosage || ''} (${m.duration || ''}) ${m.instructions || ''}`.trim())
      .join('\n')
    const docName = doctor?.full_name?.startsWith('Dr.') ? doctor.full_name : `Dr. ${doctor?.full_name || 'OzoSarthi Doctor'}`
    const text = `*OzoSarthi Digital Prescription*\nDoctor: ${docName}\nPatient: ${rx.patient_name}\nDiagnosis: ${rx.diagnosis}\n\n*Medicines:*\n${medsText}\n\nAdvice: ${rx.general_advice || '-'}${rx.follow_up_date ? `\nFollow-up: ${rx.follow_up_date}` : ''}`
    if (navigator.share) {
      navigator.share({ title: `Rx for ${rx.patient_name}`, text }).catch(() => {})
    } else {
      navigator.clipboard.writeText(text)
      toast.success('Prescription summary copied to clipboard!')
    }
  }

  const doctorDisplayName = doctor?.full_name?.startsWith('Dr.') ? doctor.full_name : `Dr. ${doctor?.full_name || 'Doctor'}`

  return (
    <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/5 p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-white/5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center">
            <FileText size={18} />
          </div>
          <div>
            <h3 className="text-lg font-black text-gray-900 dark:text-white">
              Issued Digital Prescriptions ({issuedPrescriptions.length})
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Verified clinical Rx records with A4 letterhead print &amp; amendment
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
          <p className="text-base font-bold text-gray-700 dark:text-gray-300">No prescriptions found</p>
          <p className="text-sm text-gray-400 mt-1">Issued prescriptions from OPD or video calls appear here automatically.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredRx.map((rx) => {
            const vitals = rx.vitals && typeof rx.vitals === 'object' ? Object.entries(rx.vitals).filter(([, v]) => v) : []
            const inv = Array.isArray(rx.investigations) ? rx.investigations.filter(Boolean) : []

            return (
              <div
                key={rx.id}
                className="p-5 rounded-2xl bg-gray-50/70 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 space-y-3.5 text-sm flex flex-col justify-between"
              >
                <div className="space-y-3.5">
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

                  {vitals.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      <span className="font-bold text-gray-500 dark:text-gray-400 flex items-center gap-1">
                        <Activity size={12} className="text-emerald-500" /> Vitals:
                      </span>
                      {vitals.map(([k, v]) => (
                        <span key={k} className="px-2 py-0.5 rounded-md bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 font-mono font-bold text-gray-700 dark:text-gray-200">
                          {k.toUpperCase()}: {v}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="bg-white dark:bg-[#0d0d0d] p-3.5 rounded-xl border border-gray-200/70 dark:border-white/5 space-y-2">
                    <span className="text-xs font-black text-gray-400 uppercase tracking-wider flex items-center gap-1">
                      <Pill size={12} className="text-emerald-500" /> Prescribed Medicines
                    </span>
                    {rx.medicines?.map((m, idx) => (
                      <div key={idx} className="flex justify-between items-center gap-2 text-sm text-gray-700 dark:text-gray-300 py-1 border-b last:border-b-0 border-gray-100 dark:border-white/5">
                        <div>
                          <span className="font-semibold">{m.name}</span>
                          {m.instructions && <span className="text-xs text-gray-400 ml-1.5">({m.instructions})</span>}
                        </div>
                        <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold shrink-0">
                          {m.dosage} ({m.duration})
                        </span>
                      </div>
                    ))}
                  </div>

                  {inv.length > 0 && (
                    <div className="text-xs text-sky-700 dark:text-sky-300 flex items-center gap-1.5 flex-wrap">
                      <FlaskConical size={12} /> <strong>Tests Advised:</strong> {inv.join(', ')}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-gray-500 dark:text-gray-400">
                    <span><strong>Advice:</strong> {rx.general_advice || 'Follow general clinical advice'}</span>
                    {rx.follow_up_date && (
                      <span className="px-2.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold">
                        Follow-up: {rx.follow_up_date}
                      </span>
                    )}
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="pt-3 border-t border-gray-200/70 dark:border-white/10 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePrintRx(rx)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer size={13} /> Print / PDF Rx
                  </button>
                  {onAmendRx && (
                    <button
                      type="button"
                      onClick={() => onAmendRx(rx)}
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 hover:border-emerald-500/40 text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit2 size={13} /> Amend Rx
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleShareRx(rx)}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 hover:border-emerald-500/40 text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 size={13} /> Share Summary
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* A4 Printable Letterhead Portal */}
      {printingRx && typeof document !== 'undefined' && createPortal(
        <div id="print-doctor-rx-container" className="hidden print:block bg-white text-gray-900 p-8 font-sans max-w-[820px] mx-auto">
          <div className="border-b-2 border-emerald-600 pb-4 mb-6 flex justify-between items-start gap-4">
            <div className="flex items-start gap-3">
              {doctor?.clinic_logo_url && hasActiveReceptionSubscription(doctor) && (
                <img
                  src={doctor.clinic_logo_url}
                  alt={doctor.clinic_name || 'Clinic Logo'}
                  className="h-14 w-14 object-contain rounded border border-gray-200 p-1"
                />
              )}
              <div>
                <h1 className="text-2xl font-black text-emerald-700">{doctor?.clinic_name || 'OzoSarthi Medical Clinic'}</h1>
                <p className="text-sm text-gray-600 mt-0.5">{doctor?.clinic_address || doctor?.city || ''}</p>
                {doctor?.phone && <p className="text-xs text-gray-500 mt-0.5">Ph: {doctor.phone}</p>}
              </div>
            </div>
            <div className="text-right">
              <p className="text-lg font-black text-gray-900">{doctorDisplayName}</p>
              <p className="text-xs font-bold text-gray-600">{doctor?.qualification || 'MBBS'}</p>
              <p className="text-xs font-mono text-gray-600">
                Reg No: {doctor?.council_registration_number || 'N/A'} ({doctor?.council_state || 'NMC'})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 bg-gray-50 p-3.5 rounded-lg border border-gray-200 mb-5 text-sm">
            <div>
              <span className="text-gray-500 font-semibold">Patient: </span>
              <strong>{printingRx.patient_name}</strong>
              {printingRx.care_appointments?.patient_age && (
                <span> ({printingRx.care_appointments.patient_age} yrs{printingRx.care_appointments?.patient_gender ? `, ${printingRx.care_appointments.patient_gender}` : ''})</span>
              )}
            </div>
            <div className="text-right">
              <span className="text-gray-500 font-semibold">Date: </span>
              <strong>{new Date(printingRx.created_at).toLocaleDateString('en-IN')}</strong>
              {printingRx.care_appointments?.token_number && (
                <span className="ml-2 font-mono">• Token #{printingRx.care_appointments.token_number}</span>
              )}
            </div>
          </div>

          {printingRx.vitals && Object.values(printingRx.vitals).some(Boolean) && (
            <div className="mb-4 text-xs text-gray-700 border border-gray-200 rounded-lg p-2.5">
              <strong>Vitals: </strong>
              {Object.entries(printingRx.vitals).filter(([, v]) => v).map(([k, v]) => `${k.toUpperCase()}: ${v}`).join('   |   ')}
            </div>
          )}

          <div className="mb-5">
            <p className="text-xs uppercase font-bold text-gray-500">Clinical Diagnosis</p>
            <p className="text-base font-bold text-gray-900 mt-0.5">{printingRx.diagnosis}</p>
          </div>

          <div className="mb-6">
            <p className="text-lg font-black text-emerald-700 mb-2">℞ Prescribed Medicines</p>
            <table className="w-full border-collapse border border-gray-300 text-sm">
              <thead>
                <tr className="bg-gray-100 text-left">
                  <th className="border border-gray-300 p-2">#</th>
                  <th className="border border-gray-300 p-2">Medicine</th>
                  <th className="border border-gray-300 p-2">Dosage</th>
                  <th className="border border-gray-300 p-2">Duration</th>
                  <th className="border border-gray-300 p-2">Instructions</th>
                </tr>
              </thead>
              <tbody>
                {(printingRx.medicines || []).map((m, idx) => (
                  <tr key={idx}>
                    <td className="border border-gray-300 p-2">{idx + 1}</td>
                    <td className="border border-gray-300 p-2 font-bold">{m.name}</td>
                    <td className="border border-gray-300 p-2 font-mono">{m.dosage || '-'}</td>
                    <td className="border border-gray-300 p-2">{m.duration || '-'}</td>
                    <td className="border border-gray-300 p-2">{m.instructions || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {Array.isArray(printingRx.investigations) && printingRx.investigations.filter(Boolean).length > 0 && (
            <div className="mb-4 text-sm">
              <strong>Investigations / Tests Advised: </strong>
              <span>{printingRx.investigations.filter(Boolean).join(', ')}</span>
            </div>
          )}

          <div className="mb-8 text-sm space-y-1">
            <p><strong>Doctor Advice:</strong> {printingRx.general_advice || '-'}</p>
            {printingRx.follow_up_date && (
              <p><strong>Next Follow-up:</strong> {printingRx.follow_up_date}</p>
            )}
          </div>

          <div className="flex justify-between items-end pt-6 border-t border-gray-300">
            <p className="text-xs text-gray-500">Generated via OzoSarthi Clinical Workstation • ozosarthi.online</p>
            <div className="flex items-end gap-4">
              {doctor?.id && hasActiveReceptionSubscription(doctor) && (
                <div className="text-center border border-gray-200 rounded p-1.5 bg-white">
                  <QRCode value={`https://ozosarthi.online/care/doctor/${doctor.id}`} size={52} />
                  <span className="block text-[8px] font-bold text-gray-500 mt-0.5 uppercase">Re-Book</span>
                </div>
              )}
              <div className="text-right">
                {(printingRx.doctor_signature_url || doctor?.signature_url) && (
                  <img
                    src={printingRx.doctor_signature_url || doctor.signature_url}
                    alt="Signature"
                    className="h-12 ml-auto mb-1 object-contain"
                  />
                )}
                <p className="font-bold text-sm">{doctorDisplayName}</p>
                <p className="text-xs text-gray-500">Authorized Digital Signature</p>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}