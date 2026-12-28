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
 * Minutes since midnight as a time of day: the opposite of {@link minutesOf}.
 *
 * @param minutes The minutes, up to `1440`.
 * @returns The time, as `HH:MM`.
 * @example timeOfDay(570) // '09:30'
 */
export const timeOfDay = (minutes: number): string => [Math.floor(minutes / 60), minutes % 60].map((part) => String(part).padStart(2, '0')).join(':')
