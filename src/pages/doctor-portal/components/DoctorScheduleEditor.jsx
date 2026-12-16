import React from 'react'
import { Calendar, Users, Sun, Moon, Building2, Video, CheckCircle2 } from 'lucide-react'
import PortalSelect from './PortalSelect'
import {
  WEEKDAYS,
  SESSION_TOKEN_LIMITS,
  buildTimeSelectOptions,
  toMinutes,
  to12Hour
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
  onMaxTokensChange,
  closedText
}) {
  const isAmber = accent === 'amber'
  const isEmerald = accent === 'emerald'
  const activeBg = isAmber
    ? 'bg-amber-50/40 dark:bg-amber-500/[0.06] border-amber-500/30'
    : isEmerald
    ? 'bg-emerald-50/40 dark:bg-emerald-500/[0.06] border-emerald-500/30'
    : 'bg-sky-50/40 dark:bg-sky-500/[0.06] border-sky-500/30'

  const pillActive = isAmber
    ? 'bg-amber-500 text-white'
    : isEmerald
    ? 'bg-emerald-600 text-white'
    : 'bg-sky-600 text-white'

  const limitBorder = isAmber
    ? 'border-amber-500/20'
    : isEmerald
    ? 'border-emerald-500/20'
    : 'border-sky-500/20'

  const iconColor = isAmber ? 'text-amber-500' : isEmerald ? 'text-emerald-500' : 'text-sky-500'

  return (
    <div
      className={`p-4 rounded-2xl border space-y-3 transition-colors ${
        enabled
          ? activeBg
          : 'bg-gray-50 dark:bg-white/[0.02] border-gray-200 dark:border-white/10 opacity-75'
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
          {enabled ? 'Open' : 'Closed'}
        </button>
      </div>

      {enabled ? (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 block mb-1">Start</span>
              <PortalSelect
                value={start}
                onChange={onStartChange}
                options={startOptions}
                buttonClassName="py-2.5 px-3 text-xs"
              />
            </div>
            <div>
              <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 block mb-1">End</span>
              <PortalSelect
                value={end}
                onChange={onEndChange}
                options={endOptions}
                buttonClassName="py-2.5 px-3 text-xs"
              />
            </div>
          </div>

          <div className={`pt-2 border-t ${limitBorder} space-y-1.5`}>
            <span className="text-[11px] font-bold text-gray-600 dark:text-gray-300 flex items-center gap-1">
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
      ) : (
        <p className="text-xs text-gray-500 dark:text-gray-400">{closedText}</p>
      )}
    </div>
  )
}

export default function DoctorScheduleEditor({ schedule, onChange, compact = false, allowClinic = true }) {
  const activeDays = schedule?.days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  const emitChange = (patch) => {
    onChange({
      ...schedule,
      ...(allowClinic ? {} : { videoSameAsClinic: false }),
      ...patch
    })
  }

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
  const videoSameAsClinic = allowClinic ? (schedule?.videoSameAsClinic ?? true) : false
  const videoMorningEnabled = schedule?.videoMorningEnabled ?? false
  const videoMorningStart = schedule?.videoMorningStart || '14:00'
  const videoMorningEnd = schedule?.videoMorningEnd || '16:00'
  const videoMorningMaxTokens = Number(schedule?.videoMorningMaxTokens ?? 15)
  const videoEveningEnabled = schedule?.videoEveningEnabled ?? true
  const videoEveningStart = schedule?.videoEveningStart || '20:30'
  const videoEveningEnd = schedule?.videoEveningEnd || '22:00'
  const videoEveningMaxTokens = Number(schedule?.videoEveningMaxTokens ?? 15)

  const toggleDay = (day) => {
    const exists = activeDays.includes(day)
    if (exists && activeDays.length === 1) return
    const nextDays = exists
      ? activeDays.filter((d) => d !== day)
      : WEEKDAYS.filter((w) => w === day || activeDays.includes(w))
    emitChange({ days: nextDays })
  }

  return (
    <div className="space-y-4">
      {/* 1. Working Days */}
      <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs sm:text-sm font-black text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
            <Calendar size={14} className="text-emerald-500" />
            Available Days
          </span>
          <div className="flex items-center gap-1.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => emitChange({ days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] })}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300 hover:border-emerald-500 cursor-pointer"
            >
              Mon–Sat
            </button>
            <button
              type="button"
              onClick={() => emitChange({ days: [...WEEKDAYS] })}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300 hover:border-emerald-500 cursor-pointer"
            >
              All 7 Days
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {WEEKDAYS.map((day) => {
            const active = activeDays.includes(day)
            return (
              <button
                key={day}
                type="button"
                onClick={() => toggleDay(day)}
                className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                  active
                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm shadow-emerald-600/20'
                    : 'bg-white dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-500 dark:text-gray-400 hover:border-gray-300'
                }`}
              >
                {day}
              </button>
            )
          })}
        </div>
      </div>

      {/* 2. IN-CLINIC VISIT TIMINGS (Only shown when In-Clinic OPD is unlocked) */}
      {allowClinic && (
        <div className="p-4 rounded-2xl bg-gray-50/70 dark:bg-white/[0.02] border border-gray-200/80 dark:border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-black text-gray-900 dark:text-white flex items-center gap-1.5">
              <Building2 size={15} className="text-emerald-500" />
              Clinic Visit Timings
            </span>
            <span className="text-[11px] font-bold text-gray-400">In-person at clinic</span>
          </div>

          <div className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-2'} gap-3`}>
            <SessionCard
              title="Morning Clinic"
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
              closedText="Morning clinic is off."
            />

            <SessionCard
              title="Evening Clinic"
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
              closedText="Evening clinic is off."
            />
          </div>
        </div>
      )}

      {/* 3. VIDEO CALL TIMINGS */}
      <div className="p-4 rounded-2xl bg-sky-50/30 dark:bg-sky-500/[0.04] border border-sky-500/25 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs sm:text-sm font-black text-gray-900 dark:text-white flex items-center gap-1.5">
              <Video size={15} className="text-sky-500" />
              Video Call Timings
            </span>
            <p className="text-[11px] text-gray-500 dark:text-gray-400">
              Patients see these hours when booking a Video Call
            </p>
          </div>

          <button
            type="button"
            onClick={() => emitChange({ videoEnabled: !videoEnabled })}
            className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-colors ${
              videoEnabled
                ? 'bg-sky-600 text-white shadow-xs'
                : 'bg-gray-200 dark:bg-white/10 text-gray-600 dark:text-gray-300'
            }`}
          >
            {videoEnabled ? 'Video Call: ON' : 'Video Call: OFF'}
          </button>
        </div>

        {videoEnabled ? (
          <>
            {allowClinic && (
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-white dark:bg-black/30 border border-gray-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => emitChange({ videoSameAsClinic: true })}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    videoSameAsClinic
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5'
                  }`}
                >
                  Same as Clinic
                </button>
                <button
                  type="button"
                  onClick={() => emitChange({ videoSameAsClinic: false })}
                  className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    !videoSameAsClinic
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5'
                  }`}
                >
                  Separate Video Time
                </button>
              </div>
            )}

            {allowClinic && videoSameAsClinic ? (
              <p className="text-xs text-gray-600 dark:text-gray-300 bg-white dark:bg-black/25 px-3.5 py-2.5 rounded-xl border border-gray-200/80 dark:border-white/10">
                Video calls are open during your Clinic Visit hours above.
              </p>
            ) : (
              <div className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-2'} gap-3`}>
                <SessionCard
                  title="Day / Afternoon Video"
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
                  closedText="Daytime video calls are off."
                />

                <SessionCard
                  title="Evening / Night Video"
                  icon={Moon}
                  accent="sky"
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
                  closedText="Evening video calls are off."
                />
              </div>
            )}
          </>
        ) : (
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {allowClinic
              ? 'Video Call booking is turned off. Only Clinic Visit is active.'
              : 'Video Call booking is turned off. Turn Video Call ON so patients can book you.'}
          </p>
        )}
      </div>

      {/* Live Preview Summary */}
      <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 space-y-1 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1.5">
            <CheckCircle2 size={14} />
            Days: {activeDays.join(', ')}
          </span>
        </div>
        {allowClinic && (
          <p className="text-gray-600 dark:text-gray-300 font-medium">
            <strong>Clinic:</strong>{' '}
            {morningEnabled ? `${to12Hour(morningStart)}–${to12Hour(morningEnd)}` : 'Morning Off'}
            {' • '}
            {eveningEnabled ? `${to12Hour(eveningStart)}–${to12Hour(eveningEnd)}` : 'Evening Off'}
          </p>
        )}
        <p className="text-sky-600 dark:text-sky-400 font-medium">
          <strong>Video Call:</strong>{' '}
          {!videoEnabled
            ? 'Off'
            : allowClinic && videoSameAsClinic
            ? 'Same as Clinic'
            : [
                videoMorningEnabled ? `${to12Hour(videoMorningStart)}–${to12Hour(videoMorningEnd)}` : null,
                videoEveningEnabled ? `${to12Hour(videoEveningStart)}–${to12Hour(videoEveningEnd)}` : null
              ]
                .filter(Boolean)
                .join(' • ') || 'Closed'}
        </p>
      </div>
    </div>
  )
}
