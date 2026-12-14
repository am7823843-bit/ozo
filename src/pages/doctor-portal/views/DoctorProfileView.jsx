import React from 'react'
import { ShieldCheck, Building2, Clock, IndianRupee, Save } from 'lucide-react'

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
  editTimings,
  setEditTimings,
  onSaveProfile,
  isSaving
}) {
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
            <span className="text-xs sm:text-sm text-emerald-600 dark:text-emerald-400 mt-1.5 inline-flex items-center gap-1.5 font-semibold">
              <ShieldCheck size={15} /> {doctor?.is_verified ? 'Verified with State / NMC Medical Council' : 'Verification Pending'}
            </span>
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

          <div>
            <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1.5">
              <Clock size={14} className="text-emerald-500" /> OPD Timings
            </label>
            <input
              type="text"
              value={editTimings}
              onChange={(e) => setEditTimings(e.target.value)}
              placeholder="Mon-Sat 10:00 AM - 08:00 PM"
              className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm sm:text-base text-gray-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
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
