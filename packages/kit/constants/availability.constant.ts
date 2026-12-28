/**
 * What a row of `availabilities` says.
 * - `hours`: a stretch of time open each week (`weekday`, `opensAt`, `closesAt`).
 * - `blocked`: a time nobody can book (`startsAt`, `endsAt`, maybe a `reason`), for the whole business or
 *   for one person of its staff.
 */
export const AVAILABILITY_TYPES = ['hours', 'blocked'] as const

/**
 * How far apart two times a client can pick are, in minutes, counted from each opening.
 * With `15`, a business open at 09:00 offers 09:00, 09:15, 09:30…
 */
export const SLOT_STEP = 15
