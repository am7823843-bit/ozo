import React, { useState } from 'react'
import {
  Clock,
  IndianRupee,
  CalendarOff,
  Plus,
  X,
  Save,
  Video,
  Building2,
  Lock,
  Info
} from 'lucide-react'
import DoctorScheduleEditor from '../components/DoctorScheduleEditor'
import { parseScheduleFromDoctor, to12Hour, getTodayISTDate } from '../../../utils/doctorSchedule'
import { isInClinicAllowedForDoctor } from '../../../utils/receptionSubscription'
import { formatINR, calcCommissionSplit } from '../../../utils/careFormatters'
import toast from 'react-hot-toast'

function InfoTip({ title, text }) {
  return (
    <span className="relative inline-flex items-center group/tip align-middle shrink-0">
      <span
        tabIndex={0}
        role="button"
        aria-label={title || 'Info'}
        className="w-4 h-4 rounded-full inline-flex items-center justify-center text-gray-400 hover:text-teal-500 cursor-help"
      >
        <Info size={13} />
      </span>
      <span className="pointer-events-none opacity-0 translate-y-1 group-hover/tip:opacity-100 group-hover/tip:translate-y-0 transition-all duration-150 absolute bottom-full left-0 mb-2 w-64 p-3 rounded-2xl bg-slate-900 dark:bg-[#0b0e14] text-white border border-white/15 shadow-2xl z-50 text-left">
        {title && <span className="block text-[11px] font-black text-teal-400 mb-0.5">{title}</span>}
        <span className="block text-[11px] font-medium text-slate-200 leading-relaxed">{text}</span>
      </span>
    </span>
  )
}

/**
 * Dedicated Timings, Fees & Leave workspace in the Doctor Portal sidebar.
 */
export default function DoctorScheduleView({
  doctor,
  receptionConfig,
  platformCommissionPct = 0,
  editFee,
  setEditFee,
  editTeleconsultFee,
  setEditTeleconsultFee,
  editSchedule,
  setEditSchedule,
  editBlockedDates,
  setEditBlockedDates,
  onSaveSchedule,
  onGoToProfile,
  isSaving
}) {
  const [newLeaveDate, setNewLeaveDate] = useState('')

  const allowClinic = isInClinicAllowedForDoctor(doctor, receptionConfig?.features)
  const schedule = editSchedule || parseScheduleFromDoctor(doctor)
  const blockedArr = Array.isArray(editBlockedDates) ? editBlockedDates : []
  const netVideoFee = calcCommissionSplit(editTeleconsultFee || 0, platformCommissionPct).doctorNet

  const handleAddLeaveDate = () => {
    if (!newLeaveDate) return
    if (blockedArr.includes(newLeaveDate)) {
      toast('Date already marked as leave')
      return
    }
    setEditBlockedDates([...blockedArr, newLeaveDate].sort())
    setNewLeaveDate('')
  }

  return (
    <form onSubmit={onSaveSchedule} className="space-y-5">
      {/* Matte Action Header */}
      <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/[0.07] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-500/12 text-teal-500 flex items-center justify-center shrink-0">
            <Clock size={18} />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white flex items-center gap-1.5">
              <span>Timings &amp; Leave</span>
              <InfoTip
                title="Separate Video & Clinic Schedules"
                text="Video Call and In-Clinic OPD keep their own separate days, hours, and patient caps. Use Copy Clinic or Same as Clinic inside Video Call if you want matching timings."
              />
            </h3>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs sm:text-sm font-black inline-flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
        >
          <Save size={15} />
          <span>{isSaving ? 'Saving...' : 'Save Timings'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Main Column: Unified Mode Schedule + Fees */}
        <div className="lg:col-span-2 space-y-5">
          <DoctorScheduleEditor
            allowClinic={allowClinic}
            schedule={schedule}
            onChange={setEditSchedule}
            onUnlockClinic={onGoToProfile}
          />

          {/* Compact Consultation Fees Card */}
          <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/[0.07] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                <IndianRupee size={15} className="text-emerald-500" />
                Consultation Fees
              </span>
              <span className="text-[11px] font-bold text-gray-400">
                Video Net: {formatINR(netVideoFee)} ({100 - Number(platformCommissionPct || 0)}%)
              </span>
            </div>

            <div className={`grid grid-cols-1 ${allowClinic ? 'sm:grid-cols-2' : ''} gap-3.5`}>
              <div>
                <label className="text-xs font-bold text-gray-600 dark:text-gray-300 mb-1.5 flex items-center gap-1.5">
                  <Video size={13} className="text-teal-500" /> Video Call Fee (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={editTeleconsultFee}
                  onChange={(e) => setEditTeleconsultFee(e.target.value)}
                  className="w-full bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-gray-900 dark:text-white font-bold focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
              </div>

              {allowClinic ? (
                <div>
                  <label className="text-xs font-bold text-gray-600 dark:text-gray-300 mb-1.5 flex items-center gap-1.5">
                    <Building2 size={13} className="text-emerald-500" /> In-Clinic OPD Fee (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={editFee}
                    onChange={(e) => setEditFee(e.target.value)}
                    className="w-full bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-gray-900 dark:text-white font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  />
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Right Rail: Leave Dates + Clean Summary */}
        <div className="space-y-5 h-fit">
          {/* Leave / Holiday Dates */}
          <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/[0.07] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                <CalendarOff size={15} className="text-amber-500" />
                Leave Dates
              </span>
              {blockedArr.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-black">
                  {blockedArr.length} Blocked
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="date"
                min={getTodayISTDate()}
                value={newLeaveDate}
                onChange={(e) => setNewLeaveDate(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 text-xs font-semibold text-gray-900 dark:text-white"
              />
              <button
                type="button"
                onClick={handleAddLeaveDate}
                className="px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus size={13} /> Block
              </button>
            </div>

            {blockedArr.length === 0 ? (
              <p className="text-[11px] text-gray-400">No holiday dates blocked.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {blockedArr.map((dt) => (
                  <span
                    key={dt}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-50 dark:bg-white/[0.04] border border-gray-200 dark:border-white/10 text-xs font-bold text-amber-600 dark:text-amber-400"
                  >
                    {dt}
                    <button
                      type="button"
                      onClick={() => setEditBlockedDates(blockedArr.filter((x) => x !== dt))}
                      className="text-gray-400 hover:text-rose-500 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Live Schedule Snapshot */}
          <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/[0.07] p-4 sm:p-5 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-gray-400">Active Schedule</h4>

            <div className="p-3 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/5 space-y-1">
              <div className="flex items-center justify-between text-xs font-black text-teal-600 dark:text-teal-400">
                <span className="flex items-center gap-1"><Video size={13} /> Video Call</span>
                <span>{schedule.videoEnabled === false ? 'OFF' : formatINR(editTeleconsultFee || 0)}</span>
              </div>
              <p className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                {(schedule.videoSameAsClinic ? schedule.days : schedule.videoDays || schedule.days).join(', ')}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                {schedule.videoEnabled === false
                  ? 'Off'
                  : allowClinic && schedule.videoSameAsClinic
                  ? 'Same as Clinic hours'
                  : [
                      schedule.videoMorningEnabled ? `${to12Hour(schedule.videoMorningStart)}–${to12Hour(schedule.videoMorningEnd)}` : null,
                      schedule.videoEveningEnabled ? `${to12Hour(schedule.videoEveningStart)}–${to12Hour(schedule.videoEveningEnd)}` : null
                    ].filter(Boolean).join(' • ') || 'Off'}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/5 space-y-1">
              <div className="flex items-center justify-between text-xs font-black text-emerald-600 dark:text-emerald-400">
                <span className="flex items-center gap-1"><Building2 size={13} /> In-Clinic OPD</span>
                <span>{allowClinic ? formatINR(editFee || 0) : <span className="inline-flex items-center gap-1 text-amber-500"><Lock size={11} /> Pro</span>}</span>
              </div>
              {allowClinic ? (
                <>
                  <p className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                    {(schedule.days || []).join(', ')}
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    {[
                      schedule.morningEnabled ? `${to12Hour(schedule.morningStart)}–${to12Hour(schedule.morningEnd)}` : null,
                      schedule.eveningEnabled ? `${to12Hour(schedule.eveningStart)}–${to12Hour(schedule.eveningEnd)}` : null
                    ].filter(Boolean).join(' • ') || 'Off'}
                  </p>
                </>
              ) : (
                <p className="text-[11px] text-gray-500 dark:text-gray-400">Unlock via Clinic Pro in Profile</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Save size={14} />
              <span>{isSaving ? 'Saving...' : 'Save Timings & Leave'}</span>
            </button>
          </div>
        </div>
      </div>
    </form>
  )
}
