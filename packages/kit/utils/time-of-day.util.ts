/**
 * A time of day as minutes since midnight.
 *
 * @param time The time, as `HH:MM`.
 * @returns The minutes, up to `1440` for `24:00`.
 * @example minutesOf('09:30') // 570
 */
export function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours! * 60 + minutes!
}

/**
 * When a range of a day closes, which may be after midnight.
 *
 * @param opensAt When it opens, as `HH:MM`.
 * @param closesAt When it closes, as `HH:MM`: the next day if it isn't later than `opensAt`.
 * @returns The minutes since the midnight before it opens, more than `1440` the next day.
 * @example closingOf('18:00', '02:00') // 1560
 */
export function closingOf(opensAt: string, closesAt: string): number {
  const closing = minutesOf(closesAt)
  return closing > minutesOf(opensAt) ? closing : closing + 1440
}

/**
 * Minutes since midnight as a time of day: the opposite of {@link minutesOf}.
 *
 * @param minutes The minutes, up to `1440`.
 * @returns The time, as `HH:MM`.
 * @example timeOfDay(570) // '09:30'
 */
export const timeOfDay = (minutes: number): string => [Math.floor(minutes / 60), minutes % 60].map((part) => String(part).padStart(2, '0')).join(':')
