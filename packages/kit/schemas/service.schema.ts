import { z } from 'zod'

import { CURRENCIES } from '../constants/currency.constant.ts'
import type { Service, ServiceWithBookings } from '../types/service.type.ts'
import { idParamsSchema } from './api.schema.ts'
import { bookingSchema } from './booking.schema.ts'
import { resourceTypeSchema } from './resource.schema.ts'

//#region Requests

/**
 * Query of `GET /services`: the business whose services to list.
 * The id comes as text in the URL and is read as a positive integer. Unknown parameters are rejected.
 *
 * @example { businessId: 7 }
 */
export const listServicesSchema = z.strictObject({
  businessId: idParamsSchema.shape.id,
})

/**
 * Body of `POST /services`: the service to add to the business `businessId`.
 * `duration` is in minutes, up to a day; `price` in the smallest unit of the business's currency
 * (`25000` millimes is 25 TND, `2500` cents is 25 EUR), `0` for a free service.
 * `breakAfter` is how many minutes to keep free after each booking, none unless given.
 * `resourceTypeId` makes a booking take a resource of that type (`GET /resources/types`): with `staffIds`, as well as
 * the time of one of these people; without, instead of it. This can't change afterwards.
 * `staffIds` are the people who perform it (`id` in the staff list): unless given, everyone but the owner,
 * or the owner if they work alone; nobody with a type of resource.
 * Unknown fields are rejected.
 *
 * @example { businessId: 7, name: 'Haircut', duration: 45, price: 25000, staffIds: [1, 3] }
 * @example { businessId: 8, resourceTypeId: 1, name: 'Dinner', duration: 120, price: 0 }
 * @example { businessId: 9, resourceTypeId: 2, name: 'Massage', duration: 60, price: 8000, staffIds: [4, 5] }
 */
export const createServiceSchema = z.strictObject({
  businessId: z.int().min(1).max(2_147_483_647),
  resourceTypeId: z.int().min(1).max(2_147_483_647).nullable().default(null),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(1000).nullable().default(null),
  duration: z.int().min(5).max(1_440),
  breakAfter: z.int().min(0).max(240).default(0),
  price: z.int().min(0).max(1_000_000_000),
  isActive: z.boolean().default(true),
  staffIds: z.array(z.int().min(1).max(2_147_483_647)).min(1).max(100).optional(),
})

/**
 * Body of `PATCH /services/:id`: only the fields sent are changed. A service stays in its business.
 * `staffIds` replaces everyone who performs the service. Same rules as {@link createServiceSchema},
 * without its defaults (`unwrap()`): they would overwrite the fields left out. Unknown fields are rejected.
 *
 * @example { price: 30000, staffIds: [3] }
 */
export const updateServiceSchema = z
  .strictObject({
    name: createServiceSchema.shape.name,
    description: createServiceSchema.shape.description.unwrap(),
    duration: createServiceSchema.shape.duration,
    breakAfter: createServiceSchema.shape.breakAfter.unwrap(),
    price: createServiceSchema.shape.price,
    isActive: createServiceSchema.shape.isActive.unwrap(),
    staffIds: createServiceSchema.shape.staffIds.unwrap(),
  })
  .partial()

//#endregion

//#region Responses

/**
 * A service as the API returns it ({@link Service}).
 */
export const serviceSchema = z.object({
  id: z.int().positive(),
  businessId: z.int().positive(),
  resourceType: resourceTypeSchema.pick({ id: true, name: true }).nullable(),
  needsStaff: z.boolean(),
  name: z.string(),
  description: z.string().nullable(),
  duration: z.int().positive(),
  breakAfter: z.int().nonnegative(),
  price: z.int().nonnegative(),
  currency: z.enum(CURRENCIES),
  isActive: z.boolean(),
  staffIds: z.array(z.int().positive()),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
}) satisfies z.ZodType<Service>

/**
 * A service just changed, with its bookings to come whose person doesn't perform it anymore ({@link ServiceWithBookings}).
 */
export const serviceWithBookingsSchema = serviceSchema.extend({
  bookings: z.array(bookingSchema),
}) satisfies z.ZodType<ServiceWithBookings>

//#endregion
