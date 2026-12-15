import React from 'react'
import { Calendar, Users, Sun, Moon, CheckCircle2, FileText } from 'lucide-react'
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

export default function DoctorScheduleEditor({ schedule, onChange, compact = false }) {
  const activeDays = schedule?.days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const morningEnabled = schedule?.morningEnabled ?? true
  const eveningEnabled = schedule?.eveningEnabled ?? true
  const morningStart = schedule?.morningStart || '10:00'
  const morningEnd = schedule?.morningEnd || '13:00'
  const morningMaxTokens = Number(schedule?.morningMaxTokens ?? 25)
  const eveningStart = schedule?.eveningStart || '17:00'
  const eveningEnd = schedule?.eveningEnd || '20:30'
  const eveningMaxTokens = Number(schedule?.eveningMaxTokens ?? 25)

  const toggleDay = (day) => {
    const exists = activeDays.includes(day)
    if (exists && activeDays.length === 1) return
    const nextDays = exists
      ? activeDays.filter((d) => d !== day)
      : WEEKDAYS.filter((w) => w === day || activeDays.includes(w))
    onChange({ ...schedule, days: nextDays })
  }

  return (
    <div className="space-y-4">
      {/* Consultation Queue Mode Info Banner */}
      <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/[0.08] border border-emerald-500/25 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
        <FileText size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        <div>
          <strong>Consultation &amp; Prescription Queue System:</strong> Patients pay per <strong>Doctor Visit / Prescription</strong> (not per 30-min clock slice) and receive serial Queue Tokens (<code className="font-mono">#1, #2, #3...</code>) inside your Morning or Evening session so you can consult comfortably at your own pace.
        </div>
      </div>

      {/* 1. Working Days */}
      <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs sm:text-sm font-black text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
            <Calendar size={14} className="text-emerald-500" />
            Clinic Working Days
          </span>
          <div className="flex items-center gap-1.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => onChange({ ...schedule, days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] })}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300 hover:border-emerald-500 cursor-pointer"
            >
              Mon–Sat
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...schedule, days: [...WEEKDAYS] })}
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
                className={`py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer border ${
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

      {/* 2. Morning & Evening OPD Sessions + Max Patients */}
      <div className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-2'} gap-4`}>
        {/* Morning Session */}
        <div className={`p-4 rounded-2xl border space-y-3 transition-colors ${
          morningEnabled
            ? 'bg-amber-50/40 dark:bg-amber-500/[0.06] border-amber-500/30'
            : 'bg-gray-50 dark:bg-white/[0.02] border-gray-200 dark:border-white/10 opacity-75'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-black text-gray-900 dark:text-white flex items-center gap-1.5">
              <Sun size={15} className="text-amber-500" />
              Morning OPD Session
            </span>
            <button
              type="button"
              onClick={() => {
                if (morningEnabled && !eveningEnabled) return
                onChange({ ...schedule, morningEnabled: !morningEnabled })
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-black uppercase cursor-pointer ${
                morningEnabled
                  ? 'bg-amber-500 text-white'
                  : 'bg-gray-200 dark:bg-white/10 text-gray-600 dark:text-gray-300'
              }`}
            >
              {morningEnabled ? 'Open' : 'Closed'}
            </button>
          </div>

          {morningEnabled ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 block mb-1">Start Time</span>
                  <PortalSelect
                    value={morningStart}
                    onChange={(val) => {
                      const nextEnd = toMinutes(morningEnd) <= toMinutes(val) ? '13:00' : morningEnd
                      onChange({ ...schedule, morningStart: val, morningEnd: nextEnd })
                    }}
                    options={MORNING_OPTIONS.filter((o) => toMinutes(o.value) < 14 * 60)}
                    buttonClassName="py-2.5 px-3 text-xs"
                  />
                </div>
                <div>
                  <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 block mb-1">End Time</span>
                  <PortalSelect
                    value={morningEnd}
                    onChange={(val) => onChange({ ...schedule, morningEnd: val })}
                    options={MORNING_OPTIONS.filter((o) => toMinutes(o.value) > toMinutes(morningStart))}
                    buttonClassName="py-2.5 px-3 text-xs"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-amber-500/20 space-y-1.5">
                <span className="text-[11px] font-bold text-gray-600 dark:text-gray-300 flex items-center gap-1">
                  <Users size={12} className="text-amber-500" />
                  Max Tokens in Morning Session
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {SESSION_TOKEN_LIMITS.map((limit) => (
                    <button
                      key={limit}
                      type="button"
                      onClick={() => onChange({ ...schedule, morningMaxTokens: limit })}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer border transition-all ${
                        morningMaxTokens === limit
                          ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                          : 'bg-white dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300'
                      }`}
                    >
                      {limit === 0 ? 'Unlimited' : `${limit} Patients`}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Morning session is off. Patients can book Evening Session tokens.
            </p>
          )}
        </div>

        {/* Evening Session */}
        <div className={`p-4 rounded-2xl border space-y-3 transition-colors ${
          eveningEnabled
            ? 'bg-sky-50/40 dark:bg-sky-500/[0.06] border-sky-500/30'
            : 'bg-gray-50 dark:bg-white/[0.02] border-gray-200 dark:border-white/10 opacity-75'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-xs sm:text-sm font-black text-gray-900 dark:text-white flex items-center gap-1.5">
              <Moon size={15} className="text-sky-500" />
              Evening OPD Session
            </span>
            <button
              type="button"
              onClick={() => {
                if (eveningEnabled && !morningEnabled) return
                onChange({ ...schedule, eveningEnabled: !eveningEnabled })
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-black uppercase cursor-pointer ${
                eveningEnabled
                  ? 'bg-sky-600 text-white'
                  : 'bg-gray-200 dark:bg-white/10 text-gray-600 dark:text-gray-300'
              }`}
            >
              {eveningEnabled ? 'Open' : 'Closed'}
            </button>
          </div>

          {eveningEnabled ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 block mb-1">Start Time</span>
                  <PortalSelect
                    value={eveningStart}
                    onChange={(val) => {
                      const nextEnd = toMinutes(eveningEnd) <= toMinutes(val) ? '21:00' : eveningEnd
                      onChange({ ...schedule, eveningStart: val, eveningEnd: nextEnd })
                    }}
                    options={EVENING_OPTIONS.filter((o) => toMinutes(o.value) < 22 * 60 + 30)}
                    buttonClassName="py-2.5 px-3 text-xs"
                  />
                </div>
                <div>
                  <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 block mb-1">End Time</span>
                  <PortalSelect
                    value={eveningEnd}
                    onChange={(val) => onChange({ ...schedule, eveningEnd: val })}
                    options={EVENING_OPTIONS.filter((o) => toMinutes(o.value) > toMinutes(eveningStart))}
                    buttonClassName="py-2.5 px-3 text-xs"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-sky-500/20 space-y-1.5">
                <span className="text-[11px] font-bold text-gray-600 dark:text-gray-300 flex items-center gap-1">
                  <Users size={12} className="text-sky-500" />
                  Max Tokens in Evening Session
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {SESSION_TOKEN_LIMITS.map((limit) => (
                    <button
                      key={limit}
                      type="button"
                      onClick={() => onChange({ ...schedule, eveningMaxTokens: limit })}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer border transition-all ${
                        eveningMaxTokens === limit
                          ? 'bg-sky-600 border-sky-600 text-white shadow-sm'
                          : 'bg-white dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300'
                      }`}
                    >
                      {limit === 0 ? 'Unlimited' : `${limit} Patients`}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Evening session is off. Patients can book Morning Session tokens.
            </p>
          )}
        </div>
      </div>

      {/* Live Queue Summary */}
      <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1.5">
          <CheckCircle2 size={14} />
          Active Days: {activeDays.join(', ')}
        </span>
        <span className="text-gray-600 dark:text-gray-300 font-mono">
          {morningEnabled
            ? `Morning (${to12Hour(morningStart)}–${to12Hour(morningEnd)}: ${morningMaxTokens === 0 ? '∞' : `${morningMaxTokens} tokens`})`
            : 'Morning Closed'}
          {' • '}
          {eveningEnabled
            ? `Evening (${to12Hour(eveningStart)}–${to12Hour(eveningEnd)}: ${eveningMaxTokens === 0 ? '∞' : `${eveningMaxTokens} tokens`})`
            : 'Evening Closed'}
        </span>
      </div>
    </div>
  )
}
