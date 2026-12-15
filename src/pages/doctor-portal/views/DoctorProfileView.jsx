import React, { useState } from 'react'
import { ShieldCheck, Building2, Clock, IndianRupee, Save, Upload, FileText, ExternalLink, RefreshCw } from 'lucide-react'
import { STATE_MEDICAL_COUNCILS, uploadDoctorCertificate } from '../../../utils/medicalCouncils'
import PortalSelect from '../components/PortalSelect'
import DoctorScheduleEditor from '../components/DoctorScheduleEditor'
import { parseScheduleFromDoctor, to12Hour } from '../../../utils/doctorSchedule'
import toast from 'react-hot-toast'

export default function DoctorProfileView({
  doctor,
  editFee,
  setEditFee,
  editTeleconsultFee,
  setEditTeleconsultFee,
  editClinicName,
  setEditClinicName,
  editClinicAddress,
  setEditClinicAddress,
  editSchedule,
  setEditSchedule,
  editCouncilState,
  setEditCouncilState,
  editHprId,
  setEditHprId,
  editCertificateUrl,
  setEditCertificateUrl,
  onSaveProfile,
  isSaving
}) {
  const [isUploadingCert, setIsUploadingCert] = useState(false)
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Main Form */}
      <div className="lg:col-span-2 bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/5 p-6 shadow-sm space-y-6">
        <div className="pb-4 border-b border-gray-100 dark:border-white/5">
          <h3 className="text-lg font-black text-gray-900 dark:text-white">
            Clinical Profile, Fees &amp; OPD Timings
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Keep your clinic address, timings, and consultation fees updated for patients on OzoCare.
          </p>
        </div>

        <form onSubmit={onSaveProfile} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">
                State / NMC Medical Registration Number
              </label>
              <input
                type="text"
                value={doctor?.council_registration_number || doctor?.registration_number || '-'}
                disabled
                className="w-full bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm sm:text-base text-gray-500 dark:text-gray-400 font-mono font-bold"
              />
              <span className={`text-xs sm:text-sm mt-1.5 inline-flex items-center gap-1.5 font-semibold ${
                doctor?.is_verified ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
              }`}>
                <ShieldCheck size={15} /> {doctor?.is_verified ? 'Verified with State / NMC Medical Council' : 'Pending Admin Verification'}
              </span>
            </div>

            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">
                State Medical Council
              </label>
              <PortalSelect
                value={editCouncilState || 'Bihar'}
                onChange={(nextState) => setEditCouncilState(nextState)}
                searchable
                searchPlaceholder="Search state medical council..."
                options={STATE_MEDICAL_COUNCILS.map((c) => ({
                  value: c.value,
                  label: c.label,
                  icon: ShieldCheck
                }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">
                ABDM HPR ID (Optional)
              </label>
              <input
                type="text"
                placeholder="14-digit Healthcare Professionals ID"
                value={editHprId}
                onChange={(e) => setEditHprId(e.target.value)}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm sm:text-base text-gray-900 dark:text-white font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>

            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">
                Council Registration Certificate
              </label>
              <div className="flex items-center gap-2">
                <label className="flex-1 flex items-center justify-center gap-2 px-3.5 py-3 rounded-xl border border-dashed border-gray-300 dark:border-white/20 bg-gray-50 dark:bg-white/5 hover:border-emerald-500 text-sm font-bold text-gray-700 dark:text-gray-200 cursor-pointer transition-colors">
                  {isUploadingCert ? (
                    <>
                      <RefreshCw size={15} className="animate-spin text-emerald-500" />
                      <span>Uploading...</span>
                    </>
                  ) : (
                    <>
                      <Upload size={15} className="text-emerald-500" />
                      <span>{editCertificateUrl ? 'Replace Certificate' : 'Upload Certificate'}</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="hidden"
                    disabled={isUploadingCert}
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      setIsUploadingCert(true)
                      try {
                        const url = await uploadDoctorCertificate(file)
                        setEditCertificateUrl(url)
                        toast.success('Certificate uploaded! Click Save Clinical Settings to apply.')
                      } catch (err) {
                        toast.error(err.message || 'Upload failed')
                      } finally {
                        setIsUploadingCert(false)
                        e.target.value = ''
                      }
                    }}
                  />
                </label>
                {editCertificateUrl && (
                  <a
                    href={editCertificateUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-sm font-bold flex items-center gap-1.5 shrink-0"
                    title="View uploaded certificate"
                  >
                    <FileText size={15} />
                    <ExternalLink size={13} />
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1.5">
                <IndianRupee size={14} className="text-emerald-500" /> In-Clinic OPD Fee (₹)
              </label>
              <input
                type="number"
                min="0"
                value={editFee}
                onChange={(e) => setEditFee(e.target.value)}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm sm:text-base text-gray-900 dark:text-white font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>

            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1.5">
                <IndianRupee size={14} className="text-sky-500" /> Video Teleconsult Fee (₹)
              </label>
              <input
                type="number"
                min="0"
                value={editTeleconsultFee}
                onChange={(e) => setEditTeleconsultFee(e.target.value)}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm sm:text-base text-gray-900 dark:text-white font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
          </div>

          <div>
            <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1.5">
              <Building2 size={14} className="text-emerald-500" /> Clinic / Hospital Name
            </label>
            <input
              type="text"
              value={editClinicName}
              onChange={(e) => setEditClinicName(e.target.value)}
              className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm sm:text-base text-gray-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>

          <div>
            <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">
              Clinic Address &amp; Landmark
            </label>
            <textarea
              rows={2}
              value={editClinicAddress}
              onChange={(e) => setEditClinicAddress(e.target.value)}
              className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm sm:text-base text-gray-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>

          <div className="pt-2 border-t border-gray-100 dark:border-white/5 space-y-2">
            <label className="font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5 text-base">
              <Clock size={16} className="text-emerald-500" /> OPD Weekly Schedule &amp; Token Capacity
            </label>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
              Set your clinic days, Morning/Evening OPD session hours, and max patient tokens per session. Patients book Consultation &amp; Rx Tokens (no fixed minute lock).
            </p>
            <DoctorScheduleEditor
              schedule={editSchedule || parseScheduleFromDoctor(doctor)}
              onChange={setEditSchedule}
            />
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-bold text-sm shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Save size={16} /> {isSaving ? 'Saving...' : 'Save Clinical Settings'}
          </button>
        </form>
      </div>

      {/* Practitioner Credential Summary Card */}
      <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/5 p-6 shadow-sm space-y-4 h-fit">
        <h4 className="text-base font-black text-gray-900 dark:text-white">Practitioner Snapshot</h4>
        <div className="space-y-3 text-sm">
          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5">
            <span className="text-gray-400 block text-xs uppercase font-bold mb-0.5">Doctor Name</span>
            <span className="font-black text-gray-900 dark:text-white text-base">
              {doctor?.full_name?.startsWith('Dr.') ? doctor.full_name : `Dr. ${doctor?.full_name || ''}`}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5">
            <span className="text-gray-400 block text-xs uppercase font-bold mb-0.5">Qualification &amp; Specialty</span>
            <span className="font-bold text-gray-800 dark:text-gray-200">
              {doctor?.qualification || 'MBBS'} • {doctor?.specialty_slug || 'General Physician'}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5">
            <span className="text-gray-400 block text-xs uppercase font-bold mb-0.5">City &amp; Contact</span>
            <span className="font-bold text-gray-800 dark:text-gray-200 block">
              {doctor?.city || 'Local Hub'} • {doctor?.phone || 'N/A'}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5 space-y-1">
            <span className="text-gray-400 block text-xs uppercase font-bold">Active Schedule</span>
            <span className="font-bold text-gray-800 dark:text-gray-200 block">
              {(editSchedule?.days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']).join(', ')}
            </span>
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold block">
              {editSchedule?.morningEnabled ? `Morning: ${to12Hour(editSchedule.morningStart)}–${to12Hour(editSchedule.morningEnd)}` : 'Morning: Closed'}
              {' • '}
              {editSchedule?.eveningEnabled ? `Evening: ${to12Hour(editSchedule.eveningStart)}–${to12Hour(editSchedule.eveningEnd)}` : 'Evening: Closed'}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5">
            <span className="text-gray-400 block text-xs uppercase font-bold mb-0.5">Total Consulted</span>
            <span className="font-black text-emerald-600 dark:text-emerald-400 text-lg">
              {doctor?.total_patients_consulted || 0} Patients
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
