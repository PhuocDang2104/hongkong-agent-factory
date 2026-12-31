// Scheduling uses Hong Kong time year-round, even when the browser is in another zone.
export const scheduleZone = 'Asia/Hong_Kong'
export const scheduleOffset = 8 * 3600000
const dayMs = 86400000

// Weekdays use ISO numbering, starting on Monday.
export const allDays = [1, 2, 3, 4, 5, 6, 7]
export const weekdays = allDays.slice(0, 5)
export const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function validDays(days: number[] = allDays) {
  return Array.isArray(days) && days.length > 0 && days.length <= 7 &&
    days.every((day, index) => Number.isInteger(day) && day > (days[index - 1] ?? 0) && day <= 7)
}

export function sameDays(a: number[] = allDays, b: number[] = allDays) {
  return a.length === b.length && a.every((day, index) => day === b[index])
}

export function dayLabel(days: number[] = allDays) {
  if (sameDays(days, allDays)) return 'Daily'
  if (sameDays(days, weekdays)) return 'Weekdays'
  if (sameDays(days, [6, 7])) return 'Weekends'
  const short = (day: number) => dayNames[day - 1].slice(0, 3)
  const groups: string[] = []
  for (let i = 0; i < days.length; i++) {
    const first = days[i]
    while (days[i + 1] === days[i] + 1) i++
    groups.push(first === days[i] ? short(first) : short(first) + '–' + short(days[i]))
  }
  return groups.join(', ')
}

// Shift timestamps before reading UTC fields so the browser's zone never changes the chosen day.
function slot(days: number[], clock: string, now: number, lastRun?: number) {
  if (!validDays(days) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(clock)) return 0
  const today = Math.floor((now + scheduleOffset) / dayMs)
  const lastDay = lastRun === undefined ? undefined : Math.floor((lastRun + scheduleOffset) / dayMs)
  const [hour, minute] = clock.split(':').map(Number)
  for (let date = today; date <= today + 7; date++) {
    if (!days.includes(new Date(date * dayMs).getUTCDay() || 7)) continue
    const target = date * dayMs - scheduleOffset + (60 * hour + minute) * 60000
    if (lastDay === undefined) {
      if (target > now) return target
    } else if (date > lastDay) return Math.max(now, target)
  }
  return 0
}

export function nextDaySlot(days: number[], clock: string, now: number) {
  return slot(days, clock, now)
}

// The tracker can catch up today only if no run has started on this Hong Kong date.
export function nextTrackerTime(days: number[], clock: string, last: number, now: number) {
  return slot(days, clock, now, last)
}
