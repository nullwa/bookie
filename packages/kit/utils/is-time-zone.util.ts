/**
 * Whether a text is the name of a time zone, as the IANA database lists them.
 * Offsets such as `+01:00` are refused: they don't follow daylight saving time.
 *
 * @param value The text to check.
 * @returns `true` for a known name; `false` for an unknown one or an offset.
 * @example isTimeZone('Africa/Tunis') // true
 */
export function isTimeZone(value: string): boolean {
  if (/^[+-]/.test(value)) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return true
  } catch {
    return false
  }
}
