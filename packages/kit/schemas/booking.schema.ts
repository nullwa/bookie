import { z } from 'zod'

import { BOOKING_STATUSES } from '../constants/booking.constant.ts'
import type { Booking } from '../types/booking.type.ts'
import { idParamsSchema, instantSchema, phoneSchema } from './api.schema.ts'
import { createUserSchema } from './user.schema.ts'

//#region Requests

/**
 * A customer the business books for, found by their phone number.
 * The names are only used when nobody has this number yet. Unknown fields are rejected.
 *
 * @example { firstName: 'Ada', lastName: 'Lovelace', phone: '+21620123456' }
 */
export const bookingCustomerSchema = z.strictObject({
  firstName: createUserSchema.shape.firstName,
  lastName: createUserSchema.shape.lastName,
  phone: phoneSchema,
})

/**
 * Body of `POST /bookings`: the service, when it starts, and maybe who performs it.
 * `startsAt` is one of the times `GET /availability` gives. Without `staffId`, someone free then is
 * chosen. With `customer`, the business books for them; without, the user books for themselves.
 * Unknown fields are rejected.
 *
 * @example { serviceId: 12, startsAt: '2027-01-04T14:00:00+01:00', staffId: 3 }
 */
export const createBookingSchema = z.strictObject({
  serviceId: z.int().min(1).max(2_147_483_647),
  startsAt: instantSchema,
  staffId: z.int().min(1).max(2_147_483_647).optional(),
  customer: bookingCustomerSchema.optional(),
})

/**
 * Body of `PATCH /bookings/:id`: another time, another person, or both. Only the fields sent are changed.
 * Unknown fields are rejected.
 *
 * @example { startsAt: '2027-01-05T10:00:00+01:00' }
 */
export const updateBookingSchema = createBookingSchema.pick({ startsAt: true, staffId: true }).partial()

/**
 * Query of `GET /bookings`: the business whose bookings to list, or nothing for the user's own.
 * The id comes as text in the URL and is read as a positive integer. Unknown parameters are rejected.
 *
 * @example { businessId: 7 }
 */
export const listBookingsSchema = z.strictObject({
  businessId: idParamsSchema.shape.id.optional(),
})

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
  confirmsAt: z.iso.datetime(),
  business: z.object({ id: z.int().positive(), name: z.string(), timezone: z.string() }),
  service: z.object({ id: z.int().positive(), name: z.string() }),
  staff: z.object({ id: z.int().positive(), firstName: z.string(), lastName: z.string() }),
  customer: z.object({ id: z.int().positive(), firstName: z.string(), lastName: z.string(), phone: z.string().nullable() }),
  createdAt: z.iso.datetime(),
}) satisfies z.ZodType<Booking>

//#endregion
