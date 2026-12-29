/**
 * Tells a date from a date and time, both already validated as ISO 8601.
 *
 * @param value The date, or the date and time.
 * @returns `true` for a date alone (`YYYY-MM-DD`), `false` for a date and time.
 */
export const isDate = (value: string): boolean => value.length === 10

/**
 * The day of the week of a date.
 *
 * @param date The date, as `YYYY-MM-DD`.
 * @returns From `1` (Monday) to `7` (Sunday).
 * @example weekdayOf('2027-01-04') // 1
 */
export const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay() || 7

/**
 * The date it is in a time zone, at an instant.
 *
 * @param instant The instant.
 * @param timeZone The IANA name of the time zone.
 * @returns The date there, as `YYYY-MM-DD`.
 * @example zonedDate(new Date('2027-01-04T23:30:00Z'), 'Africa/Tunis') // '2027-01-05'
 */
export const zonedDate = (instant: Date, timeZone: string): string => new Date(instant.getTime() + offsetAt(instant.getTime(), timeZone)).toISOString().slice(0, 10)

/**
 * An instant as people write it, in a time zone.
 *
 * @param instant The instant, as an ISO 8601 string.
 * @param timeZone The IANA name of the time zone.
 * @returns The weekday, date and time there.
 * @example zonedText('2027-01-04T13:00:00.000Z', 'Africa/Tunis') // 'Monday 4 January 2027 at 14:00'
 */
export const zonedText = (instant: string, timeZone: string): string =>
  new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(instant))

/**
 * The instant a clock in a time zone shows a time, on a date.
 * When the clocks go forward, a time that is skipped is moved by as much (02:30 becomes 03:30). When they
 * go back, a time that comes twice is the first one.
 *
 * @param date The date there, as `YYYY-MM-DD`.
 * @param minutes The time there, in minutes since midnight; `1440` is the next midnight.
 * @param timeZone The IANA name of the time zone.
 * @returns The instant.
 * @example zonedInstant('2027-01-04', 540, 'Africa/Tunis') // 2027-01-04T08:00:00.000Z
 */
export function zonedInstant(date: string, minutes: number, timeZone: string): Date {
  const local = Date.parse(`${date}T00:00:00Z`) + minutes * MINUTE
  // The offsets on either side of any change that day.
  const before = offsetAt(local - DAY, timeZone)
  const after = offsetAt(local + DAY, timeZone)
  const match = [before, after].find((offset) => offsetAt(local - offset, timeZone) === offset)
  return new Date(local - (match ?? before))
}

/**
 * The same time of day in a time zone, some days later.
 *
 * @param instant The instant.
 * @param days How many days later; `0` gives the same instant.
 * @param timeZone The IANA name of the time zone.
 * @returns The instant, which is an hour off a whole number of days when the clocks change in between.
 * @example zonedShift(new Date('2030-03-25T09:00:00Z'), 7, 'Europe/Paris') // 2030-04-01T08:00:00.000Z
 */
export function zonedShift(instant: Date, days: number, timeZone: string): Date {
  if (days === 0) return instant
  const local = instant.getTime() + offsetAt(instant.getTime(), timeZone)
  const midnight = Math.floor(local / DAY) * DAY
  return zonedInstant(new Date(midnight + days * DAY).toISOString().slice(0, 10), (local - midnight) / MINUTE, timeZone)
}

//#region Helpers

/**
 * A minute, in milliseconds.
 */
const MINUTE = 60_000

/**
 * A day, in milliseconds.
 */
const DAY = 24 * 60 * MINUTE

/**
 * How far ahead of UTC a time zone is at an instant.
 *
 * @param instant The instant, in milliseconds since 1970.
 * @param timeZone The IANA name of the time zone.
 * @returns The offset in milliseconds, negative behind UTC.
 */
function offsetAt(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(instant)
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((candidate) => candidate.type === type)!.value)
  return Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'), part('second')) - Math.floor(instant / 1000) * 1000
}

//#endregion
