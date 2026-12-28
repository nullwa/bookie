/**
 * The day of the week of a date.
 *
 * @param date The date, as `YYYY-MM-DD`.
 * @returns From `1` (Monday) to `7` (Sunday).
 * @example weekdayOf('2027-01-04') // 1
 */
export const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay() || 7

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
