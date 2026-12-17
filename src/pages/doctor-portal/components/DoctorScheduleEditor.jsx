import React, { useEffect, useState } from 'react'
import { Calendar, Users, Sun, Moon, Building2, Video, Lock, Copy, ArrowRight } from 'lucide-react'
import PortalSelect from './PortalSelect'
import ToggleSwitch from '../../../components/ui/ToggleSwitch'
import {
  WEEKDAYS,
  SESSION_TOKEN_LIMITS,
  buildTimeSelectOptions,
  toMinutes
} from '../../../utils/doctorSchedule'

const MORNING_OPTIONS = buildTimeSelectOptions(6, 15, 30)
const EVENING_OPTIONS = buildTimeSelectOptions(14, 23, 30)
const ALL_DAY_OPTIONS = buildTimeSelectOptions(6, 23, 30)

function SessionCard({
  title,
  icon: Icon,
  accent = 'amber',
  enabled,
  canToggleOff = true,
  onToggle,
  start,
  end,
  onStartChange,
  onEndChange,
  startOptions,
  endOptions,
  maxTokens,
  onMaxTokensChange
}) {
  const pillActive =
    accent === 'amber'
      ? 'bg-amber-500 text-white'
      : accent === 'emerald'
      ? 'bg-emerald-600 text-white'
      : 'bg-teal-600 text-white'

  const iconColor =
    accent === 'amber'
      ? 'text-amber-500'
      : accent === 'emerald'
      ? 'text-emerald-500'
      : 'text-teal-500'

  return (
    <div
      className={`p-4 rounded-2xl border space-y-3 transition-opacity ${
        enabled
          ? 'bg-gray-50/70 dark:bg-white/[0.03] border-gray-200/80 dark:border-white/[0.08]'
          : 'bg-gray-50/40 dark:bg-white/[0.015] border-gray-200/60 dark:border-white/[0.05] opacity-70'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs sm:text-sm font-black text-gray-900 dark:text-white flex items-center gap-1.5">
          <Icon size={15} className={iconColor} />
          {title}
        </span>
        <button
          type="button"
          onClick={() => {
            if (enabled && !canToggleOff) return
            onToggle()
          }}
          className={`px-2.5 py-1 rounded-full text-[11px] font-black uppercase cursor-pointer ${
            enabled
              ? pillActive
              : 'bg-gray-200 dark:bg-white/10 text-gray-600 dark:text-gray-300'
          }`}
        >
          {enabled ? 'Open' : 'Off'}
        </button>
      </div>

      {enabled && (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 block mb-1">Start</span>
              <PortalSelect
                value={start}
                onChange={onStartChange}
                options={startOptions}
                buttonClassName="py-2 px-3 text-xs"
              />
            </div>
            <div>
              <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 block mb-1">End</span>
              <PortalSelect
                value={end}
                onChange={onEndChange}
                options={endOptions}
                buttonClassName="py-2 px-3 text-xs"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-gray-200/70 dark:border-white/[0.07] space-y-1.5">
            <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 flex items-center gap-1">
              <Users size={12} className={iconColor} />
              Max Patients
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SESSION_TOKEN_LIMITS.map((limit) => (
                <button
                  key={limit}
                  type="button"
                  onClick={() => onMaxTokensChange(limit)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer border transition-all ${
                    maxTokens === limit
                      ? `${pillActive} border-transparent shadow-sm`
                      : 'bg-white dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {limit === 0 ? 'No Limit' : `${limit}`}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

/**
 * Unified matte schedule editor keeping Video Call and In-Clinic OPD completely independent
 * under one consistent tabbed interface.
 */
export default function DoctorScheduleEditor({
  schedule,
  onChange,
  compact = false,
  allowClinic = true,
  onUnlockClinic
}) {
  const [modeTab, setModeTab] = useState(allowClinic ? 'clinic' : 'video')

  useEffect(() => {
    if (!allowClinic && modeTab === 'clinic') {
      // Keep user able to click Clinic tab manually to see unlock option, don't force away unless initial mount
    }
  }, [allowClinic, modeTab])

  const emitChange = (patch) => {
    onChange({
      ...schedule,
      ...(allowClinic ? {} : { videoSameAsClinic: false }),
      ...patch
    })
  }

  // Independent Working Days
  const clinicDays = schedule?.days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const videoSameAsClinic = allowClinic ? Boolean(schedule?.videoSameAsClinic) : false
  const videoDays = videoSameAsClinic
    ? clinicDays
    : (schedule?.videoDays && schedule.videoDays.length > 0 ? schedule.videoDays : clinicDays)

  // Clinic Visit timings
  const morningEnabled = schedule?.morningEnabled ?? true
  const eveningEnabled = schedule?.eveningEnabled ?? true
  const morningStart = schedule?.morningStart || '10:00'
  const morningEnd = schedule?.morningEnd || '13:00'
  const morningMaxTokens = Number(schedule?.morningMaxTokens ?? 25)
  const eveningStart = schedule?.eveningStart || '17:00'
  const eveningEnd = schedule?.eveningEnd || '20:30'
  const eveningMaxTokens = Number(schedule?.eveningMaxTokens ?? 25)

  // Video Call timings
  const videoEnabled = schedule?.videoEnabled ?? true
  const videoMorningEnabled = schedule?.videoMorningEnabled ?? false
  const videoMorningStart = schedule?.videoMorningStart || '14:00'
  const videoMorningEnd = schedule?.videoMorningEnd || '16:00'
  const videoMorningMaxTokens = Number(schedule?.videoMorningMaxTokens ?? 15)
  const videoEveningEnabled = schedule?.videoEveningEnabled ?? true
  const videoEveningStart = schedule?.videoEveningStart || '20:30'
  const videoEveningEnd = schedule?.videoEveningEnd || '22:00'
  const videoEveningMaxTokens = Number(schedule?.videoEveningMaxTokens ?? 15)

  const toggleModeDay = (targetMode, day) => {
    const current = targetMode === 'clinic' ? clinicDays : videoDays
    const exists = current.includes(day)
    if (exists && current.length === 1) return
    const nextDays = exists
      ? current.filter((d) => d !== day)
      : WEEKDAYS.filter((w) => w === day || current.includes(w))
    if (targetMode === 'clinic') {
      emitChange({ days: nextDays })
    } else {
      emitChange({ videoDays: nextDays, videoSameAsClinic: false })
    }
  }

  const handleCopyClinicToVideo = () => {
    emitChange({
      videoSameAsClinic: false,
      videoDays: [...clinicDays],
      videoMorningEnabled: morningEnabled,
      videoMorningStart: morningStart,
      videoMorningEnd: morningEnd,
      videoMorningMaxTokens: morningMaxTokens,
      videoEveningEnabled: eveningEnabled,
      videoEveningStart: eveningStart,
      videoEveningEnd: eveningEnd,
      videoEveningMaxTokens: eveningMaxTokens
    })
  }

  const displayedDays = modeTab === 'clinic' ? clinicDays : videoDays
  const daysDisabled = modeTab === 'video' && videoSameAsClinic

  return (
    <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/[0.07] p-4 sm:p-5 space-y-4">
      {/* Unified Mode Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-gray-100 dark:border-white/[0.06]">
        <div className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-white/[0.04] border border-gray-200/70 dark:border-white/[0.07] gap-1">
          <button
            type="button"
            onClick={() => setModeTab('video')}
            className={`px-3.5 py-2 rounded-lg text-xs font-black inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              modeTab === 'video'
                ? 'bg-teal-600 text-white shadow-xs'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <Video size={14} />
            <span>Video Call</span>
            <span className={`w-1.5 h-1.5 rounded-full ${videoEnabled ? 'bg-emerald-300' : 'bg-gray-400'}`} />
          </button>

          <button
            type="button"
            onClick={() => setModeTab('clinic')}
            className={`px-3.5 py-2 rounded-lg text-xs font-black inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              modeTab === 'clinic'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <Building2 size={14} />
            <span>In-Clinic OPD</span>
            {!allowClinic && <Lock size={11} className="opacity-80" />}
          </button>
        </div>

        {/* Mode-specific Header Controls */}
        {modeTab === 'video' && (
          <div className="flex flex-wrap items-center gap-2.5">
            {allowClinic && videoEnabled && (
              <>
                <button
                  type="button"
                  onClick={handleCopyClinicToVideo}
                  className="px-2.5 py-1.5 rounded-lg bg-gray-50 dark:bg-white/[0.04] hover:bg-gray-100 dark:hover:bg-white/[0.08] border border-gray-200 dark:border-white/10 text-[11px] font-bold text-gray-700 dark:text-gray-200 inline-flex items-center gap-1 cursor-pointer"
                  title="Copy Clinic hours once into Video Call so you can edit separately"
                >
                  <Copy size={11} className="text-teal-500" />
                  <span>Copy Clinic</span>
                </button>
                <div
                  onClick={() => emitChange({ videoSameAsClinic: !videoSameAsClinic })}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-50 dark:bg-white/[0.04] border border-gray-200 dark:border-white/10 cursor-pointer"
                >
                  <span className="text-[11px] font-bold text-gray-600 dark:text-gray-300">Same as Clinic</span>
                  <ToggleSwitch
                    checked={videoSameAsClinic}
                    onChange={(next) => emitChange({ videoSameAsClinic: next })}
                    size="sm"
                    color="teal"
                  />
                </div>
              </>
            )}

            <div
              onClick={() => emitChange({ videoEnabled: !videoEnabled })}
              className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-gray-50 dark:bg-white/[0.04] border border-gray-200 dark:border-white/10 cursor-pointer"
            >
              <span className="text-[11px] font-black text-gray-700 dark:text-gray-200">
                {videoEnabled ? 'Video ON' : 'Video OFF'}
              </span>
              <ToggleSwitch
                checked={videoEnabled}
                onChange={(next) => emitChange({ videoEnabled: next })}
                size="sm"
                color="teal"
              />
            </div>
          </div>
        )}

        {modeTab === 'clinic' && allowClinic && (
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-black">
            In-Clinic Active
          </span>
        )}
      </div>

      {/* CLINIC LOCKED STATE */}
      {modeTab === 'clinic' && !allowClinic ? (
        <div className="p-6 rounded-2xl bg-gray-50 dark:bg-white/[0.02] border border-gray-200/80 dark:border-white/[0.07] text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center mx-auto">
            <Lock size={18} />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-black text-gray-900 dark:text-white">In-Clinic OPD Locked</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Activate Clinic Pro to set Morning/Evening OPD hours &amp; accept walk-in bookings.
            </p>
          </div>
          {onUnlockClinic && (
            <button
              type="button"
              onClick={onUnlockClinic}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Unlock Clinic Pro</span>
              <ArrowRight size={13} />
            </button>
          )}
        </div>
      ) : modeTab === 'video' && !videoEnabled ? (
        <div className="p-5 rounded-2xl bg-gray-50 dark:bg-white/[0.02] border border-gray-200/80 dark:border-white/[0.07] flex items-center justify-between gap-3">
          <span className="text-xs font-bold text-gray-500 dark:text-gray-400">
            Video Call booking is turned OFF.
          </span>
          <button
            type="button"
            onClick={() => emitChange({ videoEnabled: true })}
            className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black cursor-pointer"
          >
            Turn ON
          </button>
        </div>
      ) : (
        <>
          {/* Mode-Specific Working Days */}
          <div className={`space-y-2 ${daysDisabled ? 'opacity-60 pointer-events-none' : ''}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-black text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                <Calendar size={13} className="text-emerald-500" />
                {modeTab === 'clinic' ? 'Clinic Working Days' : 'Video Working Days'}
              </span>
              <div className="flex items-center gap-1.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() =>
                    emitChange(
                      modeTab === 'clinic'
                        ? { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] }
                        : { videoDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], videoSameAsClinic: false }
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-gray-50 dark:bg-white/[0.04] border border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300 hover:border-emerald-500 cursor-pointer"
                >
                  Mon–Sat
                </button>
                <button
                  type="button"
                  onClick={() =>
                    emitChange(
                      modeTab === 'clinic'
                        ? { days: [...WEEKDAYS] }
                        : { videoDays: [...WEEKDAYS], videoSameAsClinic: false }
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-gray-50 dark:bg-white/[0.04] border border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300 hover:border-emerald-500 cursor-pointer"
                >
                  All 7 Days
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((day) => {
                const active = displayedDays.includes(day)
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleModeDay(modeTab, day)}
                    className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                      active
                        ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                        : 'bg-gray-50 dark:bg-white/[0.03] border-gray-200 dark:border-white/10 text-gray-500 dark:text-gray-400 hover:border-gray-300'
                    }`}
                  >
                    {day}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Sessions for Active Mode */}
          {modeTab === 'clinic' ? (
            <div className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-2'} gap-3`}>
              <SessionCard
                title="Morning OPD"
                icon={Sun}
                accent="amber"
                enabled={morningEnabled}
                canToggleOff={eveningEnabled}
                onToggle={() => emitChange({ morningEnabled: !morningEnabled })}
                start={morningStart}
                end={morningEnd}
                onStartChange={(val) => {
                  const nextEnd = toMinutes(morningEnd) <= toMinutes(val) ? '13:00' : morningEnd
                  emitChange({ morningStart: val, morningEnd: nextEnd })
                }}
                onEndChange={(val) => emitChange({ morningEnd: val })}
                startOptions={MORNING_OPTIONS.filter((o) => toMinutes(o.value) < 14 * 60)}
                endOptions={MORNING_OPTIONS.filter((o) => toMinutes(o.value) > toMinutes(morningStart))}
                maxTokens={morningMaxTokens}
                onMaxTokensChange={(limit) => emitChange({ morningMaxTokens: limit })}
              />

              <SessionCard
                title="Evening OPD"
                icon={Moon}
                accent="emerald"
                enabled={eveningEnabled}
                canToggleOff={morningEnabled}
                onToggle={() => emitChange({ eveningEnabled: !eveningEnabled })}
                start={eveningStart}
                end={eveningEnd}
                onStartChange={(val) => {
                  const nextEnd = toMinutes(eveningEnd) <= toMinutes(val) ? '21:00' : eveningEnd
                  emitChange({ eveningStart: val, eveningEnd: nextEnd })
                }}
                onEndChange={(val) => emitChange({ eveningEnd: val })}
                startOptions={EVENING_OPTIONS.filter((o) => toMinutes(o.value) < 22 * 60 + 30)}
                endOptions={EVENING_OPTIONS.filter((o) => toMinutes(o.value) > toMinutes(eveningStart))}
                maxTokens={eveningMaxTokens}
                onMaxTokensChange={(limit) => emitChange({ eveningMaxTokens: limit })}
              />
            </div>
          ) : videoSameAsClinic ? (
            <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/[0.07] flex items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-gray-600 dark:text-gray-300">
                Video Call uses your In-Clinic OPD days &amp; hours.
              </span>
              <button
                type="button"
                onClick={() => emitChange({ videoSameAsClinic: false })}
                className="px-3 py-1 rounded-lg bg-teal-600 text-white font-black cursor-pointer shrink-0"
              >
                Customize Video
              </button>
            </div>
          ) : (
            <div className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-2'} gap-3`}>
              <SessionCard
                title="Day Video"
                icon={Sun}
                accent="amber"
                enabled={videoMorningEnabled}
                canToggleOff={videoEveningEnabled}
                onToggle={() => emitChange({ videoMorningEnabled: !videoMorningEnabled })}
                start={videoMorningStart}
                end={videoMorningEnd}
                onStartChange={(val) => {
                  const nextEnd = toMinutes(videoMorningEnd) <= toMinutes(val)
                    ? ALL_DAY_OPTIONS.find((o) => toMinutes(o.value) > toMinutes(val))?.value || '16:00'
                    : videoMorningEnd
                  emitChange({ videoMorningStart: val, videoMorningEnd: nextEnd })
                }}
                onEndChange={(val) => emitChange({ videoMorningEnd: val })}
                startOptions={ALL_DAY_OPTIONS.filter((o) => toMinutes(o.value) < 18 * 60)}
                endOptions={ALL_DAY_OPTIONS.filter((o) => toMinutes(o.value) > toMinutes(videoMorningStart))}
                maxTokens={videoMorningMaxTokens}
                onMaxTokensChange={(limit) => emitChange({ videoMorningMaxTokens: limit })}
              />

              <SessionCard
                title="Night / Evening Video"
                icon={Moon}
                accent="teal"
                enabled={videoEveningEnabled}
                canToggleOff={videoMorningEnabled}
                onToggle={() => emitChange({ videoEveningEnabled: !videoEveningEnabled })}
                start={videoEveningStart}
                end={videoEveningEnd}
                onStartChange={(val) => {
                  const nextEnd = toMinutes(videoEveningEnd) <= toMinutes(val)
                    ? ALL_DAY_OPTIONS.find((o) => toMinutes(o.value) > toMinutes(val))?.value || '22:00'
                    : videoEveningEnd
                  emitChange({ videoEveningStart: val, videoEveningEnd: nextEnd })
                }}
                onEndChange={(val) => emitChange({ videoEveningEnd: val })}
                startOptions={EVENING_OPTIONS.filter((o) => toMinutes(o.value) < 23 * 60)}
                endOptions={EVENING_OPTIONS.filter((o) => toMinutes(o.value) > toMinutes(videoEveningStart))}
                maxTokens={videoEveningMaxTokens}
                onMaxTokensChange={(limit) => emitChange({ videoEveningMaxTokens: limit })}
              />
            </div>
          )}
        </>
      )}
    </div>
  )
}
