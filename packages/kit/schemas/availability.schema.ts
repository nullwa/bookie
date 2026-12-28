import { z } from 'zod'

import type { Availability, DayOff, OpeningHours, OpeningRange, Slot } from '../types/availability.type.ts'
import { minutesOf } from '../utils/time-of-day.util.ts'
import { dateSchema, idParamsSchema } from './api.schema.ts'

//#region Opening hours

/**
 * A stretch of time open each week ({@link OpeningRange}).
 * It closes after it opens, on the same day: a night is two ranges, up to `24:00` and from `00:00` the next day.
 *
 * @example { weekday: 1, opensAt: '09:00', closesAt: '12:30' }
 */
export const openingRangeSchema = z
  .strictObject({
    weekday: z.int().min(1).max(7),
    opensAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM, e.g. 09:00'),
    closesAt: z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/, 'Use HH:MM, up to 24:00'),
  })
  .refine(({ opensAt, closesAt }) => minutesOf(opensAt) < minutesOf(closesAt), { path: ['closesAt'], error: 'Must be after opensAt' }) satisfies z.ZodType<OpeningRange>

/**
 * Query of `GET /availability/hours`: the business, and someone who works there to read their own week.
 * The ids come as text in the URL and are read as positive integers. Unknown parameters are rejected.
 *
 * @example { businessId: 7, staffId: 3 }
 */
export const readOpeningHoursSchema = z.strictObject({
  businessId: idParamsSchema.shape.id,
  staffId: idParamsSchema.shape.id.optional(),
})

/**
 * Body of `PUT /availability/hours`: the whole week, which replaces the previous one.
 * For the business, or for someone who works there with `staffId`. An empty `hours` closes the business
 * all week, and puts someone back on the business's hours. Ranges of a day can't overlap. Unknown fields
 * are rejected.
 *
 * @example { businessId: 7, hours: [{ weekday: 1, opensAt: '09:00', closesAt: '17:00' }] }
 */
export const setOpeningHoursSchema = z.strictObject({
  businessId: z.int().min(1).max(2_147_483_647),
  staffId: z.int().min(1).max(2_147_483_647).nullable().default(null),
  hours: z
    .array(openingRangeSchema)
    .max(50)
    .refine((hours) => !hours.some((a, i) => hours.some((b, j) => i < j && a.weekday === b.weekday && a.opensAt < b.closesAt && b.opensAt < a.closesAt)), 'The ranges of a day overlap'),
})

/**
 * The week of a business, or of someone who works there ({@link OpeningHours}).
 */
export const openingHoursSchema = z.object({
  businessId: z.int().positive(),
  staffId: z.int().positive().nullable(),
  inherited: z.boolean(),
  hours: z.array(openingRangeSchema),
}) satisfies z.ZodType<OpeningHours>

//#endregion

//#region Days off

/**
 * Query of `GET /availability/days-off`: the business whose days off to list, its staff's included.
 * The id comes as text in the URL and is read as a positive integer. Unknown parameters are rejected.
 *
 * @example { businessId: 7 }
 */
export const listDaysOffSchema = z.strictObject({
  businessId: idParamsSchema.shape.id,
})

/**
 * Body of `POST /availability/days-off`: whole days off, for the business, or for someone who works there with `staffId`.
 * Both dates are off; the same one twice is a single day. Unknown fields are rejected.
 *
 * @example { businessId: 7, staffId: 3, startsOn: '2027-08-01', endsOn: '2027-08-15', reason: 'Holidays' }
 */
export const createDayOffSchema = z
  .strictObject({
    businessId: z.int().min(1).max(2_147_483_647),
    staffId: z.int().min(1).max(2_147_483_647).nullable().default(null),
    startsOn: dateSchema,
    endsOn: dateSchema,
    reason: z.string().trim().min(1).max(255).nullable().default(null),
  })
  .refine(({ startsOn, endsOn }) => startsOn <= endsOn, { path: ['endsOn'], error: "Can't be before startsOn" })

/**
 * Days off as the API returns them ({@link DayOff}).
 */
export const dayOffSchema = z.object({
  id: z.int().positive(),
  businessId: z.int().positive(),
  staffId: z.int().positive().nullable(),
  startsOn: z.iso.date(),
  endsOn: z.iso.date(),
  reason: z.string().nullable(),
  createdAt: z.iso.datetime(),
}) satisfies z.ZodType<DayOff>

//#endregion

//#region Availability

/**
 * Query of `GET /availability`: the service, the date, and someone in particular to perform it.
 * `date` is a day in the business's time zone. Unknown parameters are rejected.
 *
 * @example { serviceId: 12, date: '2027-01-04', staffId: 3 }
 */
export const findAvailabilitySchema = z.strictObject({
  serviceId: idParamsSchema.shape.id,
  date: dateSchema,
  staffId: idParamsSchema.shape.id.optional(),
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
