/**
 * The units {@link formatDuration} writes, from the largest, with their length in seconds.
 */
const DURATION_UNITS = [
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
  ['second', 1],
] as const

/**
 * A number of seconds as people write it, in the largest unit that divides it evenly.
 *
 * @param seconds The duration, in seconds.
 * @returns E.g. `1 day`, `2 hours`, `90 minutes`, `1 second`.
 * @example
 * formatDuration(86_400) // '1 day'
 * formatDuration(5_400) // '90 minutes'
 */
export function formatDuration(seconds: number): string {
  const [unit, length] = DURATION_UNITS.find(([, length]) => seconds % length === 0) ?? DURATION_UNITS[3]
  const count = Math.round(seconds / length)
  return `${count} ${unit}${count === 1 ? '' : 's'}`
}
