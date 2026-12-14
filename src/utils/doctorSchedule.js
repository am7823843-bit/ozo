export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const FULL_TO_SHORT_DAY = {
  monday: 'Mon',
  mon: 'Mon',
  tuesday: 'Tue',
  tue: 'Tue',
  wednesday: 'Wed',
  wed: 'Wed',
  thursday: 'Thu',
  thu: 'Thu',
  friday: 'Fri',
  fri: 'Fri',
  saturday: 'Sat',
  sat: 'Sat',
  sunday: 'Sun',
  sun: 'Sun'
}

export const SLOT_DURATIONS = [15, 20, 30, 45, 60]

export function normalizeAvailableDays(rawDays) {
  if (!Array.isArray(rawDays) || rawDays.length === 0) {
    return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  }
  const normalized = rawDays
    .map((d) => FULL_TO_SHORT_DAY[String(d || '').trim().toLowerCase()])
    .filter(Boolean)
  const unique = Array.from(new Set(normalized))
  return unique.length > 0 ? unique : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
}

export function toMinutes(time24 = '09:00') {
  const [hStr, mStr] = String(time24).split(':')
  const h = parseInt(hStr, 10)
  const m = parseInt(mStr, 10)
  if (Number.isNaN(h) || Number.isNaN(m)) return 0
  return h * 60 + m
}

export function minutesTo24Hour(totalMins) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function to12Hour(time24 = '09:00') {
  const [hStr, mStr] = String(time24).split(':')
  let h = parseInt(hStr, 10)
  const m = parseInt(mStr, 10) || 0
  if (Number.isNaN(h)) return String(time24)
  const period = h >= 12 ? 'PM' : 'AM'
  if (h === 0) h = 12
  else if (h > 12) h -= 12
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`
}

export function parse12HourTo24(str = '') {
  const match = String(str).trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  if (!match) return null
  let h = parseInt(match[1], 10)
  const m = parseInt(match[2], 10)
  const mod = match[3].toUpperCase()
  if (mod === 'PM' && h < 12) h += 12
  if (mod === 'AM' && h === 12) h = 0
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function parseTimeRange(rangeStr, fallbackStart, fallbackEnd) {
  if (!rangeStr || typeof rangeStr !== 'string') {
    return { start: fallbackStart, end: fallbackEnd }
  }
  const parts = rangeStr.split(/[-–]/).map((s) => s.trim())
  if (parts.length !== 2) {
    return { start: fallbackStart, end: fallbackEnd }
  }
  const start = parse12HourTo24(parts[0])
  const end = parse12HourTo24(parts[1])
  if (!start || !end || toMinutes(end) <= toMinutes(start)) {
    return { start: fallbackStart, end: fallbackEnd }
  }
  return { start, end }
}

export function buildTimeSelectOptions(startHour = 6, endHour = 23, stepMins = 30) {
  const options = []
  for (let mins = startHour * 60; mins <= endHour * 60; mins += stepMins) {
    const val = minutesTo24Hour(mins)
    options.push({
      value: val,
      label: to12Hour(val)
    })
  }
  return options
}

export function parseScheduleFromDoctor(doc) {
  const slots = doc?.timing_slots && typeof doc.timing_slots === 'object' ? doc.timing_slots : {}
  const morningRaw = slots.morning
  const eveningRaw = slots.evening

  const morningEnabled =
    slots.morning_enabled !== undefined
      ? Boolean(slots.morning_enabled)
      : Boolean(morningRaw && String(morningRaw).toLowerCase() !== 'closed')

  const eveningEnabled =
    slots.evening_enabled !== undefined
      ? Boolean(slots.evening_enabled)
      : Boolean(eveningRaw && String(eveningRaw).toLowerCase() !== 'closed')

  const morningRange = parseTimeRange(morningRaw, '10:00', '13:00')
  const eveningRange = parseTimeRange(eveningRaw, '17:00', '20:30')

  const duration = Number(slots.slot_duration_mins)
  const slotDurationMins = SLOT_DURATIONS.includes(duration) ? duration : 30

  return {
    days: normalizeAvailableDays(doc?.available_days),
    morningEnabled,
    morningStart: morningRange.start,
    morningEnd: morningRange.end,
    eveningEnabled,
    eveningStart: eveningRange.start,
    eveningEnd: eveningRange.end,
    slotDurationMins
  }
}

export function serializeScheduleForDb(schedule) {
  const days = normalizeAvailableDays(schedule?.days)
  const duration = SLOT_DURATIONS.includes(Number(schedule?.slotDurationMins))
    ? Number(schedule.slotDurationMins)
    : 30

  const morningValid = schedule?.morningEnabled && toMinutes(schedule.morningEnd) > toMinutes(schedule.morningStart)
  const eveningValid = schedule?.eveningEnabled && toMinutes(schedule.eveningEnd) > toMinutes(schedule.eveningStart)

  return {
    available_days: days,
    timing_slots: {
      morning: morningValid ? `${to12Hour(schedule.morningStart)} - ${to12Hour(schedule.morningEnd)}` : null,
      evening: eveningValid ? `${to12Hour(schedule.eveningStart)} - ${to12Hour(schedule.eveningEnd)}` : null,
      morning_enabled: Boolean(morningValid),
      evening_enabled: Boolean(eveningValid),
      slot_duration_mins: duration
    }
  }
}

export function generateTimeSlotsFrom24Range(start24, end24, durationMins = 30) {
  const startM = toMinutes(start24)
  const endM = toMinutes(end24)
  const step = Math.max(10, Number(durationMins) || 30)
  if (endM <= startM) return []

  const slots = []
  for (let cur = startM; cur + step <= endM; cur += step) {
    slots.push(`${to12Hour(minutesTo24Hour(cur))} - ${to12Hour(minutesTo24Hour(cur + step))}`)
  }
  return slots
}

export function buildBookableSlotsForDoctor(doc) {
  const parsed = parseScheduleFromDoctor(doc)
  const morningSlots = parsed.morningEnabled
    ? generateTimeSlotsFrom24Range(parsed.morningStart, parsed.morningEnd, parsed.slotDurationMins)
    : []
  const eveningSlots = parsed.eveningEnabled
    ? generateTimeSlotsFrom24Range(parsed.eveningStart, parsed.eveningEnd, parsed.slotDurationMins)
    : []

  return {
    activeDays: parsed.days,
    slotDurationMins: parsed.slotDurationMins,
    morningEnabled: parsed.morningEnabled,
    eveningEnabled: parsed.eveningEnabled,
    morningLabel: parsed.morningEnabled ? `${to12Hour(parsed.morningStart)} – ${to12Hour(parsed.morningEnd)}` : 'Closed',
    eveningLabel: parsed.eveningEnabled ? `${to12Hour(parsed.eveningStart)} – ${to12Hour(parsed.eveningEnd)}` : 'Closed',
    morningSlots,
    eveningSlots
  }
}

export function getWeekdayShortForDate(dateStr) {
  if (!dateStr) return 'Mon'
  const [y, m, d] = String(dateStr).split('-').map((n) => parseInt(n, 10))
  if (!y || !m || !d) return 'Mon'
  const dt = new Date(y, m - 1, d)
  const jsDay = dt.getDay() // 0 = Sun, 1 = Mon...
  const map = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return map[jsDay] || 'Mon'
}

export function isDateAvailableForDoctor(dateStr, doc) {
  const activeDays = normalizeAvailableDays(doc?.available_days)
  const dayShort = getWeekdayShortForDate(dateStr)
  return activeDays.includes(dayShort)
}
