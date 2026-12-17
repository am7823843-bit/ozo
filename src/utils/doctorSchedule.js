export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function getTodayISTDate(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(date)
  } catch {
    const utcMs = date.getTime() + 330 * 60 * 1000
    return new Date(utcMs).toISOString().split('T')[0]
  }
}

export function getCurrentISTMinutes(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(date)
    const [h, m] = parts.split(':').map((n) => parseInt(n, 10))
    if (!Number.isNaN(h) && !Number.isNaN(m)) return h * 60 + m
  } catch {}
  return date.getHours() * 60 + date.getMinutes()
}

export function isDateBlockedForDoctor(dateStr, doc) {
  if (!dateStr || !Array.isArray(doc?.blocked_dates)) return false
  return doc.blocked_dates.includes(dateStr)
}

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

export const SESSION_TOKEN_LIMITS = [15, 25, 40, 60, 0] // 0 = Unlimited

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

  const morningMaxTokens = slots.morning_max_tokens !== undefined ? Math.max(0, Number(slots.morning_max_tokens) || 0) : 25
  const eveningMaxTokens = slots.evening_max_tokens !== undefined ? Math.max(0, Number(slots.evening_max_tokens) || 0) : 25

  const videoEnabled = slots.video_enabled !== undefined ? Boolean(slots.video_enabled) : true
  const videoSameAsClinic = slots.video_same_as_clinic !== undefined ? Boolean(slots.video_same_as_clinic) : false
  const days = normalizeAvailableDays(doc?.available_days)
  const videoDays = Array.isArray(slots.video_days) && slots.video_days.length > 0
    ? normalizeAvailableDays(slots.video_days)
    : days

  const videoMorningRaw = slots.video_morning
  const videoEveningRaw = slots.video_evening

  const videoMorningEnabled =
    slots.video_morning_enabled !== undefined
      ? Boolean(slots.video_morning_enabled)
      : Boolean(videoMorningRaw && String(videoMorningRaw).toLowerCase() !== 'closed')

  const videoEveningEnabled =
    slots.video_evening_enabled !== undefined
      ? Boolean(slots.video_evening_enabled)
      : true

  const videoMorningRange = parseTimeRange(videoMorningRaw, '14:00', '16:00')
  const videoEveningRange = parseTimeRange(videoEveningRaw, '20:30', '22:00')

  const videoMorningMaxTokens =
    slots.video_morning_max_tokens !== undefined ? Math.max(0, Number(slots.video_morning_max_tokens) || 0) : 15
  const videoEveningMaxTokens =
    slots.video_evening_max_tokens !== undefined ? Math.max(0, Number(slots.video_evening_max_tokens) || 0) : 15

  return {
    days,
    morningEnabled,
    morningStart: morningRange.start,
    morningEnd: morningRange.end,
    morningMaxTokens,
    eveningEnabled,
    eveningStart: eveningRange.start,
    eveningEnd: eveningRange.end,
    eveningMaxTokens,
    videoEnabled,
    videoSameAsClinic,
    videoDays,
    videoMorningEnabled,
    videoMorningStart: videoMorningRange.start,
    videoMorningEnd: videoMorningRange.end,
    videoMorningMaxTokens,
    videoEveningEnabled,
    videoEveningStart: videoEveningRange.start,
    videoEveningEnd: videoEveningRange.end,
    videoEveningMaxTokens
  }
}

export function serializeScheduleForDb(schedule) {
  const days = normalizeAvailableDays(schedule?.days)
  const videoSameAsClinic = schedule?.videoSameAsClinic !== undefined ? Boolean(schedule.videoSameAsClinic) : false
  const videoDays = videoSameAsClinic
    ? days
    : normalizeAvailableDays(schedule?.videoDays || days)
  const morningValid = schedule?.morningEnabled && toMinutes(schedule.morningEnd) > toMinutes(schedule.morningStart)
  const eveningValid = schedule?.eveningEnabled && toMinutes(schedule.eveningEnd) > toMinutes(schedule.eveningStart)

  const videoEnabled = schedule?.videoEnabled !== undefined ? Boolean(schedule.videoEnabled) : true
  const videoMorningValid =
    videoEnabled &&
    !videoSameAsClinic &&
    schedule?.videoMorningEnabled &&
    toMinutes(schedule.videoMorningEnd) > toMinutes(schedule.videoMorningStart)
  const videoEveningValid =
    videoEnabled &&
    !videoSameAsClinic &&
    schedule?.videoEveningEnabled &&
    toMinutes(schedule.videoEveningEnd) > toMinutes(schedule.videoEveningStart)

  return {
    available_days: days,
    timing_slots: {
      morning: morningValid ? `${to12Hour(schedule.morningStart)} - ${to12Hour(schedule.morningEnd)}` : null,
      evening: eveningValid ? `${to12Hour(schedule.eveningStart)} - ${to12Hour(schedule.eveningEnd)}` : null,
      morning_enabled: Boolean(morningValid),
      evening_enabled: Boolean(eveningValid),
      morning_max_tokens: Math.max(0, Number(schedule?.morningMaxTokens ?? 25) || 0),
      evening_max_tokens: Math.max(0, Number(schedule?.eveningMaxTokens ?? 25) || 0),
      video_enabled: videoEnabled,
      video_same_as_clinic: videoSameAsClinic,
      video_days: videoDays,
      video_morning: videoMorningValid ? `${to12Hour(schedule.videoMorningStart)} - ${to12Hour(schedule.videoMorningEnd)}` : null,
      video_evening: videoEveningValid ? `${to12Hour(schedule.videoEveningStart)} - ${to12Hour(schedule.videoEveningEnd)}` : null,
      video_morning_enabled: Boolean(videoMorningValid),
      video_evening_enabled: Boolean(videoEveningValid),
      video_morning_max_tokens: Math.max(0, Number(schedule?.videoMorningMaxTokens ?? 15) || 0),
      video_evening_max_tokens: Math.max(0, Number(schedule?.videoEveningMaxTokens ?? 15) || 0)
    }
  }
}

export function buildSessionsForDoctor(doc, mode = 'clinic_visit') {
  const parsed = parseScheduleFromDoctor(doc)
  const clinicSessions = []

  if (parsed.morningEnabled) {
    const timeRange = `${to12Hour(parsed.morningStart)} - ${to12Hour(parsed.morningEnd)}`
    clinicSessions.push({
      key: 'morning',
      mode: 'clinic_visit',
      title: 'Morning Clinic',
      timeRange,
      slotValue: `Morning Session (${timeRange})`,
      start24: parsed.morningStart,
      end24: parsed.morningEnd,
      maxTokens: parsed.morningMaxTokens
    })
  }

  if (parsed.eveningEnabled) {
    const timeRange = `${to12Hour(parsed.eveningStart)} - ${to12Hour(parsed.eveningEnd)}`
    clinicSessions.push({
      key: 'evening',
      mode: 'clinic_visit',
      title: 'Evening Clinic',
      timeRange,
      slotValue: `Evening Session (${timeRange})`,
      start24: parsed.eveningStart,
      end24: parsed.eveningEnd,
      maxTokens: parsed.eveningMaxTokens
    })
  }

  let videoSessions = []
  if (parsed.videoEnabled) {
    if (parsed.videoSameAsClinic) {
      videoSessions = clinicSessions.map((s) => ({
        ...s,
        mode: 'teleconsult',
        title: s.key === 'evening' ? 'Evening Video' : 'Morning Video'
      }))
    } else {
      if (parsed.videoMorningEnabled) {
        const timeRange = `${to12Hour(parsed.videoMorningStart)} - ${to12Hour(parsed.videoMorningEnd)}`
        const isAfternoon = toMinutes(parsed.videoMorningStart) >= 12 * 60
        videoSessions.push({
          key: 'morning',
          mode: 'teleconsult',
          title: isAfternoon ? 'Afternoon Video' : 'Morning Video',
          timeRange,
          slotValue: `${isAfternoon ? 'Afternoon' : 'Morning'} Video (${timeRange})`,
          start24: parsed.videoMorningStart,
          end24: parsed.videoMorningEnd,
          maxTokens: parsed.videoMorningMaxTokens
        })
      }
      if (parsed.videoEveningEnabled) {
        const timeRange = `${to12Hour(parsed.videoEveningStart)} - ${to12Hour(parsed.videoEveningEnd)}`
        const isNight = toMinutes(parsed.videoEveningStart) >= 20 * 60
        videoSessions.push({
          key: 'evening',
          mode: 'teleconsult',
          title: isNight ? 'Night Video' : 'Evening Video',
          timeRange,
          slotValue: `${isNight ? 'Night' : 'Evening'} Video (${timeRange})`,
          start24: parsed.videoEveningStart,
          end24: parsed.videoEveningEnd,
          maxTokens: parsed.videoEveningMaxTokens
        })
      }
    }
  }

  const sessions = mode === 'teleconsult' ? videoSessions : clinicSessions

  return {
    activeDays: mode === 'teleconsult' ? parsed.videoDays : parsed.days,
    clinicDays: parsed.days,
    videoDays: parsed.videoDays,
    morningEnabled: parsed.morningEnabled,
    eveningEnabled: parsed.eveningEnabled,
    morningLabel: parsed.morningEnabled ? `${to12Hour(parsed.morningStart)} – ${to12Hour(parsed.morningEnd)}` : 'Closed',
    eveningLabel: parsed.eveningEnabled ? `${to12Hour(parsed.eveningStart)} – ${to12Hour(parsed.eveningEnd)}` : 'Closed',
    morningMaxTokens: parsed.morningMaxTokens,
    eveningMaxTokens: parsed.eveningMaxTokens,
    videoEnabled: parsed.videoEnabled,
    videoSameAsClinic: parsed.videoSameAsClinic,
    videoMorningLabel: !parsed.videoEnabled
      ? 'Off'
      : parsed.videoSameAsClinic
      ? (parsed.morningEnabled ? `${to12Hour(parsed.morningStart)} – ${to12Hour(parsed.morningEnd)}` : 'Closed')
      : parsed.videoMorningEnabled
      ? `${to12Hour(parsed.videoMorningStart)} – ${to12Hour(parsed.videoMorningEnd)}`
      : 'Closed',
    videoEveningLabel: !parsed.videoEnabled
      ? 'Off'
      : parsed.videoSameAsClinic
      ? (parsed.eveningEnabled ? `${to12Hour(parsed.eveningStart)} – ${to12Hour(parsed.eveningEnd)}` : 'Closed')
      : parsed.videoEveningEnabled
      ? `${to12Hour(parsed.videoEveningStart)} – ${to12Hour(parsed.videoEveningEnd)}`
      : 'Closed',
    clinicSessions,
    videoSessions,
    sessions
  }
}

export const buildBookableSlotsForDoctor = buildSessionsForDoctor

export function isSessionEndedToday(end24, selectedDate, todayStr) {
  if (!selectedDate || !todayStr || selectedDate !== todayStr || !end24) return false
  return getCurrentISTMinutes() >= toMinutes(end24)
}

export function getWeekdayShortForDate(dateStr) {
  if (!dateStr) return 'Mon'
  const [y, m, d] = String(dateStr).split('-').map((n) => parseInt(n, 10))
  if (!y || !m || !d) return 'Mon'
  const dt = new Date(y, m - 1, d)
  const jsDay = dt.getDay()
  const map = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return map[jsDay] || 'Mon'
}

export function isDateAvailableForDoctor(dateStr, doc, mode = 'clinic_visit') {
  if (isDateBlockedForDoctor(dateStr, doc)) return false
  const slots = doc?.timing_slots && typeof doc.timing_slots === 'object' ? doc.timing_slots : {}
  const useVideoDays =
    mode === 'teleconsult' &&
    slots.video_same_as_clinic !== true &&
    Array.isArray(slots.video_days) &&
    slots.video_days.length > 0
  const activeDays = normalizeAvailableDays(useVideoDays ? slots.video_days : doc?.available_days)
  const dayShort = getWeekdayShortForDate(dateStr)
  return activeDays.includes(dayShort)
}
