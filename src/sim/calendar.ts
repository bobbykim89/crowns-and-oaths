// The game calendar: months and their lengths come from game data. The rules know months by ID only; their
// names are text, shown by the UI through localization.

export interface Month {
  id: string
  days: number
}

export interface Calendar {
  months: readonly Month[]
}

/** A calendar date. Month and day count from 1. */
export interface GameDate {
  year: number
  month: number
  day: number
}

export function daysInYear(calendar: Calendar): number {
  return calendar.months.reduce((sum, m) => sum + m.days, 0)
}

/** Days since 1 January of year 1, which is day 0. The calendar has no leap years. */
export function toDayNumber(calendar: Calendar, date: GameDate): number {
  let days = (date.year - 1) * daysInYear(calendar)
  for (let m = 0; m < date.month - 1; m++) days += calendar.months[m]!.days
  return days + date.day - 1
}

export function fromDayNumber(calendar: Calendar, dayNumber: number): GameDate {
  const yearLength = daysInYear(calendar)
  const year = Math.floor(dayNumber / yearLength) + 1
  let rest = dayNumber - (year - 1) * yearLength
  let month = 0
  while (rest >= calendar.months[month]!.days) {
    rest -= calendar.months[month]!.days
    month++
  }
  return { year, month: month + 1, day: rest + 1 }
}
