import { z } from 'zod'

import { BOOKING_PARTIES, BOOKING_STATUSES } from '../constants/booking.constant.ts'
import { CURRENCIES } from '../constants/currency.constant.ts'
import type { Booking, BookingPage } from '../types/booking.type.ts'
import { dateSchema, idParamsSchema, instantSchema, pageSchema, phoneSchema } from './api.schema.ts'
import { createUserSchema } from './user.schema.ts'

//#region Requests

/**
 * A customer the business books for, found by their phone number.
 * The names are only used when nobody has this number yet. Without a number, for a walk-in, it is a new customer each
 * time, and nobody can take over the booking. Unknown fields are rejected.
 *
 * @example { firstName: 'Ada', lastName: 'Lovelace', phone: '+21620123456' }
 */
export const bookingCustomerSchema = z.strictObject({
  firstName: createUserSchema.shape.firstName,
  lastName: createUserSchema.shape.lastName,
  phone: phoneSchema.optional(),
})

/**
 * Body of `POST /bookings`: the service, when it starts, and maybe who performs it.
 * `startsAt` is one of the times `GET /availability` gives, or any time from now on for the business. Without `staffId`, it waits
 * for someone of the business to take it. When the service takes a resource, the
 * smallest one free for the `guests` who come, `1` unless given, is kept; there is no `staffId` if nobody performs it. With `customer`, the business books for them; without, the user books for themselves. `note` is
 * anything the business should know.
 * Unknown fields are rejected.
 *
 * @example { serviceId: 12, startsAt: '2027-01-04T14:00:00+01:00', staffId: 3 }
 * @example { serviceId: 15, startsAt: '2027-01-04T20:00:00+01:00', guests: 4 }
 */
export const createBookingSchema = z.strictObject({
  serviceId: z.int().min(1).max(2_147_483_647),
  startsAt: instantSchema,
  staffId: z.int().min(1).max(2_147_483_647).optional(),
  guests: z.int().min(1).max(1_000).optional(),
  customer: bookingCustomerSchema.optional(),
  note: z.string().trim().min(1).max(500).optional(),
})

/**
 * Body of `PATCH /bookings/:id`: another time, who performs it, how many guests
 * come, or the resource (`resourceId`, for the business). Only the fields sent are changed.
 * Unknown fields are rejected.
 *
 * @example { startsAt: '2027-01-05T10:00:00+01:00' }
 */
export const updateBookingSchema = createBookingSchema
  .pick({ startsAt: true, staffId: true, guests: true })
  .extend({ resourceId: z.int().min(1).max(2_147_483_647) })
  .partial()

/**
 * Body of `POST /bookings/:id/cancel`: why, if they want to say. The whole body can be left out.
 * Unknown fields are rejected.
 *
 * @example { reason: 'Grace is ill today.' }
 */
export const cancelBookingSchema = z
  .strictObject({
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .default({})

/**
 * Body of `POST /bookings/:id/attendance`: whether the customer came. Unknown fields are rejected.
 *
 * @example { came: false }
 */
export const setAttendanceSchema = z.strictObject({
  came: z.boolean(),
})

/**
 * Query of `GET /bookings`: the business whose bookings to list, or nothing for the user's own.
 * - `customerId`: only those of a customer of this business.
 * - `status`: one or more of {@link BOOKING_STATUSES}, separated by commas.
 * - `from`, `to`: only those that start between these dates, both included, where their business is.
 * - `order`: `asc`, unless given, for the earliest first, or `desc` for the latest first.
 *
 * The ids and the page come as text in the URL and are read as positive integers. Unknown parameters are rejected.
 *
 * @example { businessId: 7, status: 'pending,confirmed', from: '2027-01-04', to: '2027-01-10' }
 */
export const listBookingsSchema = z
  .strictObject({
    businessId: idParamsSchema.shape.id.optional(),
    customerId: idParamsSchema.shape.id.optional(),
    status: z
      .string()
      .transform((list) => list.split(','))
      .pipe(z.array(z.enum(BOOKING_STATUSES)))
      .optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    order: z.enum(['asc', 'desc']).default('asc'),
    page: pageSchema,
  })
  .refine(({ businessId, customerId }) => customerId === undefined || businessId !== undefined, { path: ['customerId'], error: 'Must be given with businessId' })
  .refine(({ from, to }) => !from || !to || from <= to, { path: ['to'], error: 'Must not be before from' })

//#endregion

//#region Responses

/**
 * A booking as the API returns it ({@link Booking}).
 */
export const bookingSchema = z.object({
  id: z.int().positive(),
  status: z.enum(BOOKING_STATUSES),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  confirmedAt: z.iso.datetime().nullable(),
  business: z.object({ id: z.int().positive(), name: z.string(), phone: z.string().nullable(), address: z.string().nullable(), timezone: z.string() }),
  service: z.object({ id: z.int().positive(), name: z.string() }),
  staff: z.object({ id: z.int().positive(), firstName: z.string(), lastName: z.string() }).nullable(),
  resource: z.object({ id: z.int().positive(), name: z.string(), type: z.string() }).nullable(),
  guests: z.int().positive().nullable(),
  price: z.int().nonnegative(),
  currency: z.enum(CURRENCIES),
  isOutsideHours: z.boolean(),
  note: z.string().nullable(),
  changeNotice: z.int().positive(),
  cancelledBy: z.enum(BOOKING_PARTIES).nullable(),
  cancelReason: z.string().nullable(),
  customer: z.object({ id: z.int().positive(), firstName: z.string(), lastName: z.string(), phone: z.string().nullable() }),
  createdAt: z.iso.datetime(),
}) satisfies z.ZodType<Booking>

/**
 * One page of bookings ({@link BookingPage}).
 */
export const bookingPageSchema = z.object({
  bookings: z.array(bookingSchema),
  page: z.int().positive(),
  perPage: z.int().positive(),
  total: z.int().nonnegative(),
}) satisfies z.ZodType<BookingPage>

//#endregion
