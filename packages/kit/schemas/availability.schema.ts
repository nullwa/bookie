import { z } from 'zod'

import type { Availability, BlockedTime, OpeningHours, OpeningRange, Slot } from '../types/availability.type.ts'
import { closingOf, minutesOf } from '../utils/time-of-day.util.ts'
import { isDate } from '../utils/zoned-time.util.ts'
import { dateSchema, idParamsSchema, instantSchema } from './api.schema.ts'
import { bookingSchema } from './booking.schema.ts'

//#region Opening hours

/**
 * A stretch of time open each week ({@link OpeningRange}).
 * It closes the next day if `closesAt` isn't later than `opensAt`, so it lasts less than a day, or a whole one from
 * `00:00` to `24:00`.
 *
 * @example { weekday: 1, opensAt: '09:00', closesAt: '12:30' }
 * @example { weekday: 5, opensAt: '18:00', closesAt: '02:00' }
 */
export const openingRangeSchema = z
  .strictObject({
    weekday: z.int().min(1).max(7),
    opensAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM, e.g. 09:00'),
    closesAt: z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/, 'Use HH:MM, up to 24:00'),
  })
  .refine(({ opensAt, closesAt }) => opensAt !== closesAt, { path: ['closesAt'], error: 'Must not be the same as opensAt' }) satisfies z.ZodType<OpeningRange>

/**
 * Query of `GET /availability/hours`: the business whose week to read.
 * The id comes as text in the URL and is read as a positive integer. Unknown parameters are rejected.
 *
 * @example { businessId: 7 }
 */
export const readOpeningHoursSchema = z.strictObject({
  businessId: idParamsSchema.shape.id,
})

/**
 * Body of `PUT /availability/hours`: the whole week of a business, which replaces the previous one.
 * An empty `hours` closes it all week. Ranges can't overlap, nor can a night and the next morning. Unknown fields are rejected.
 *
 * @example { businessId: 7, hours: [{ weekday: 1, opensAt: '09:00', closesAt: '17:00' }] }
 */
export const setOpeningHoursSchema = z.strictObject({
  businessId: z.int().min(1).max(2_147_483_647),
  hours: z
    .array(openingRangeSchema)
    .max(50)
    .refine((hours) => !hours.some((a, i) => hours.some((b, j) => i < j && isOverlapping(a, b))), 'Some ranges overlap'),
})

/**
 * The week of a business ({@link OpeningHours}).
 */
export const openingHoursSchema = z.object({
  businessId: z.int().positive(),
  hours: z.array(openingRangeSchema),
  bookings: z.array(bookingSchema),
}) satisfies z.ZodType<OpeningHours>

//#endregion

//#region Blocked time

/**
 * Query of `GET /availability/blocked`: the business whose blocked times to list.
 * The id comes as text in the URL and is read as a positive integer. Unknown parameters are rejected.
 *
 * @example { businessId: 7 }
 */
export const listBlockedTimesSchema = z.strictObject({
  businessId: idParamsSchema.shape.id,
})

/**
 * Body of `POST /availability/blocked`: a time nobody can book, from a minute to several weeks.
 * For the whole business, for one person with `staffId`, or for one resource with `resourceId`, never both.
 * Unknown fields are rejected.
 *
 * `startsAt` and `endsAt` are either two instants, or two dates for whole days in the business's time
 * zone: `endsAt` is then the last day blocked, the same as `startsAt` for a single one.
 *
 * `weekly` blocks the same time every week from then on; it then lasts a week at most.
 *
 * @example { businessId: 7, startsAt: '2027-01-04', endsAt: '2027-01-04', reason: 'Closed for works' }
 * @example { businessId: 7, staffId: 3, startsAt: '2027-01-04T14:00:00+01:00', endsAt: '2027-01-04T15:00:00+01:00', reason: 'Dentist' }
 * @example { businessId: 7, staffId: 3, startsAt: '2027-01-04', endsAt: '2027-01-04', weekly: true, reason: 'Never works on Mondays' }
 * @example { businessId: 7, resourceId: 5, startsAt: '2027-01-04', endsAt: '2027-01-08', reason: 'Broken table' }
 */
export const createBlockedTimeSchema = z
  .strictObject({
    businessId: z.int().min(1).max(2_147_483_647),
    staffId: z.int().min(1).max(2_147_483_647).nullable().default(null),
    resourceId: z.int().min(1).max(2_147_483_647).nullable().default(null),
    startsAt: z.union([instantSchema, dateSchema], 'Must be a date and time with its offset, or a date, from 2000 to 2100'),
    endsAt: z.union([instantSchema, dateSchema], 'Must be a date and time with its offset, or a date, from 2000 to 2100'),
    weekly: z.boolean().default(false),
    reason: z.string().trim().min(1).max(255).nullable().default(null),
  })
  .refine(({ staffId, resourceId }) => staffId === null || resourceId === null, { path: ['resourceId'], error: 'Must not be given with staffId' })
  .refine(({ startsAt, endsAt }) => isDate(startsAt) === isDate(endsAt), { path: ['endsAt'], error: 'Must be a date if startsAt is one, and a date and time otherwise', abort: true })
  .refine(({ startsAt, endsAt }) => (isDate(startsAt) ? startsAt <= endsAt : Date.parse(startsAt) < Date.parse(endsAt)), { path: ['endsAt'], error: 'Must be after startsAt' })
  .refine(({ startsAt, endsAt, weekly }) => !weekly || Date.parse(endsAt) - Date.parse(startsAt) <= (isDate(startsAt) ? 6 : 7) * 86_400_000, { path: ['endsAt'], error: 'Must be within a week of startsAt to repeat every week' })

/**
 * A blocked time as the API returns it ({@link BlockedTime}).
 */
export const blockedTimeSchema = z.object({
  id: z.int().positive(),
  businessId: z.int().positive(),
  staffId: z.int().positive().nullable(),
  resourceId: z.int().positive().nullable(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  weekly: z.boolean(),
  reason: z.string().nullable(),
  bookings: z.array(bookingSchema),
  createdAt: z.iso.datetime(),
}) satisfies z.ZodType<BlockedTime>

//#endregion

//#region Availability

/**
 * Query of `GET /availability`: the service, the date, and someone in particular to perform it.
 * `date` is a day in the business's time zone. For a resource, `guests` is how many people come, `1` unless
 * given. Unknown parameters are rejected.
 *
 * @example { serviceId: 12, date: '2027-01-04', staffId: 3 }
 */
export const findAvailabilitySchema = z.strictObject({
  serviceId: idParamsSchema.shape.id,
  date: dateSchema,
  staffId: idParamsSchema.shape.id.optional(),
  guests: idParamsSchema.shape.id.optional(),
})

/**
 * A time a service can start ({@link Slot}).
 */
export const slotSchema = z.object({
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  staffIds: z.array(z.int().positive()),
}) satisfies z.ZodType<Slot>

/**
 * The times a service can start on a date ({@link Availability}).
 */
export const availabilitySchema = z.object({
  serviceId: z.int().positive(),
  date: z.iso.date(),
  timezone: z.string(),
  slots: z.array(slotSchema),
}) satisfies z.ZodType<Availability>

//#endregion

//#region Helpers

/**
 * A day, in minutes.
 */
const DAY = 24 * 60

/**
 * Whether two ranges of a week share some time. Touching isn't enough.
 *
 * @param a One.
 * @param b The other.
 * @returns `true` if they do, a Sunday night with a Monday morning too; `false` otherwise.
 */
function isOverlapping(a: OpeningRange, b: OpeningRange): boolean {
  const [first, second] = [a, b].map(({ weekday, opensAt, closesAt }) => ({ start: weekday * DAY + minutesOf(opensAt), end: weekday * DAY + closingOf(opensAt, closesAt) }))
  return [-7, 0, 7].some((days) => first!.start + days * DAY < second!.end && second!.start < first!.end + days * DAY)
}

//#endregion
