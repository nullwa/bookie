import { z } from 'zod'

import { BOOKING_RULES } from '../constants/booking.constant.ts'
import { BUSINESS_MAX_PHOTOS } from '../constants/business.constant.ts'
import { CURRENCIES } from '../constants/currency.constant.ts'
import type { Business, BusinessCustomer, BusinessCustomerPage, BusinessPage, BusinessPhoto, BusinessProfile, BusinessRules, BusinessSummary, BusinessWithBookings, PublicService } from '../types/business.type.ts'
import { isTimeZone } from '../utils/is-time-zone.util.ts'
import { idParamsSchema, pageSchema, phoneSchema, searchSchema } from './api.schema.ts'
import { openingRangeSchema } from './availability.schema.ts'
import { bookingSchema } from './booking.schema.ts'
import { serviceSchema } from './service.schema.ts'

//#region Requests

/**
 * Body of `POST /businesses`.
 * Only the name is required; the time zone is `Africa/Tunis` and the currency `TND` unless given. The phone number is in the
 * international format, without spaces. The owner is the signed-in user, never a field: unknown fields
 * are rejected.
 *
 * @example { name: 'Salon Yasmine', phone: '+21671123456', timezone: 'Africa/Tunis' }
 */
export const createBusinessSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(1000).nullable().default(null),
  phone: phoneSchema.nullable().default(null),
  address: z.string().trim().min(1).max(255).nullable().default(null),
  timezone: z.string().max(64).refine(isTimeZone, 'Unknown time zone').default('Africa/Tunis'),
  currency: z.enum(CURRENCIES).default('TND'),
})

/**
 * Body of `PATCH /businesses/mine/:id`: only the fields sent are changed, and `null` empties one.
 * Same rules as {@link createBusinessSchema}, without its defaults (`unwrap()`): they would overwrite
 * the fields left out. The rules for clients stay within {@link BOOKING_RULES}. Unknown fields are rejected.
 *
 * @example { name: 'Salon Yasmine & Co', address: null }
 * @example { changeNotice: 24, autoConfirm: true }
 */
export const updateBusinessSchema = z
  .strictObject({
    name: createBusinessSchema.shape.name,
    description: createBusinessSchema.shape.description.unwrap(),
    phone: createBusinessSchema.shape.phone.unwrap(),
    address: createBusinessSchema.shape.address.unwrap(),
    timezone: createBusinessSchema.shape.timezone.unwrap(),
    currency: createBusinessSchema.shape.currency.unwrap(),
    changeNotice: z.int().min(BOOKING_RULES.changeNotice.min).max(BOOKING_RULES.changeNotice.max),
    maxDaysAhead: z.int().min(BOOKING_RULES.maxDaysAhead.min).max(BOOKING_RULES.maxDaysAhead.max),
    maxUpcoming: z.int().min(BOOKING_RULES.maxUpcoming.min).max(BOOKING_RULES.maxUpcoming.max),
    autoConfirm: z.boolean(),
  })
  .partial()

/**
 * Query of `GET /businesses`: words to look for, and the page, the first unless given.
 * `search` is looked for in the name, the description, the address and the names of the services. The page comes as
 * text in the URL and is read as a positive integer. Unknown parameters are rejected.
 *
 * @example { search: 'massage', page: 2 }
 */
export const findBusinessesSchema = z.strictObject({
  search: searchSchema,
  page: pageSchema,
})

/**
 * Route parameters of `GET /businesses/:slug`. Unknown parameters are rejected.
 *
 * @example { slug: 'salon-yasmine' }
 */
export const businessSlugParamsSchema = z.strictObject({
  slug: z.string().min(1).max(100),
})

/**
 * Query of `GET /businesses/mine/:id/customers`: words to look for in their name or phone number, and the page.
 * Unknown parameters are rejected.
 *
 * @example { search: 'ada', page: 1 }
 */
export const listCustomersSchema = z.strictObject({
  search: searchSchema,
  page: pageSchema,
})

/**
 * Route parameters of `POST /businesses/mine/:id/customers/:customerId/block` and `…/unblock`. Unknown parameters are
 * rejected.
 *
 * @example { id: 1, customerId: 9 }
 */
export const businessCustomerParamsSchema = z.strictObject({
  id: idParamsSchema.shape.id,
  customerId: idParamsSchema.shape.id,
})

/**
 * Route parameters of `DELETE /businesses/mine/:id/photos/:photoId`. Unknown parameters are rejected.
 *
 * @example { id: 1, photoId: 4 }
 */
export const businessPhotoParamsSchema = z.strictObject({
  id: idParamsSchema.shape.id,
  photoId: idParamsSchema.shape.id,
})

/**
 * Body of `PUT /businesses/mine/:id/photos`: every photo of the business, in the new order.
 * Unknown fields are rejected.
 *
 * @example { photoIds: [6, 4, 5] }
 */
export const orderPhotosSchema = z.strictObject({
  photoIds: z.array(z.int().min(1).max(2_147_483_647)).max(BUSINESS_MAX_PHOTOS),
})

//#endregion

//#region Responses

/**
 * What a business asks of its clients ({@link BusinessRules}).
 */
export const businessRulesSchema = z.object({
  changeNotice: z.int().positive(),
  maxDaysAhead: z.int().positive(),
  maxUpcoming: z.int().positive(),
  autoConfirm: z.boolean(),
}) satisfies z.ZodType<BusinessRules>

/**
 * A business as the API returns it ({@link Business}).
 * Dates are ISO 8601 strings.
 */
export const businessSchema = z.object({
  id: z.int().positive(),
  ownerId: z.int().positive(),
  name: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  logoUrl: z.url().nullable(),
  timezone: z.string(),
  currency: z.enum(CURRENCIES),
  ...businessRulesSchema.shape,
  pausedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
}) satisfies z.ZodType<Business>

/**
 * A business just paused, with its bookings to come ({@link BusinessWithBookings}).
 */
export const businessWithBookingsSchema = businessSchema.extend({
  bookings: z.array(bookingSchema),
}) satisfies z.ZodType<BusinessWithBookings>

/**
 * A business as anyone can see it ({@link BusinessSummary}).
 */
export const businessSummarySchema = businessSchema.pick({ id: true, name: true, slug: true, description: true, phone: true, address: true, logoUrl: true, timezone: true, currency: true }) satisfies z.ZodType<BusinessSummary>

/**
 * A photo of a business ({@link BusinessPhoto}).
 */
export const businessPhotoSchema = z.object({
  id: z.int().positive(),
  url: z.url(),
}) satisfies z.ZodType<BusinessPhoto>

/**
 * One page of the businesses found ({@link BusinessPage}).
 */
export const businessPageSchema = z.object({
  businesses: z.array(businessSummarySchema),
  page: z.int().positive(),
  perPage: z.int().positive(),
  total: z.int().nonnegative(),
}) satisfies z.ZodType<BusinessPage>

/**
 * A service as anyone can see it ({@link PublicService}).
 */
export const publicServiceSchema = serviceSchema.pick({ id: true, name: true, description: true, duration: true, price: true, currency: true, resourceType: true, needsStaff: true }).extend({
  staff: z.array(z.object({ id: z.int().positive(), firstName: z.string(), lastName: z.string(), avatarUrl: z.url().nullable() })),
}) satisfies z.ZodType<PublicService>

/**
 * The page of a business ({@link BusinessProfile}).
 */
export const businessProfileSchema = businessSummarySchema.extend({
  ...businessRulesSchema.shape,
  photos: z.array(businessPhotoSchema),
  hours: z.array(openingRangeSchema),
  services: z.array(publicServiceSchema),
}) satisfies z.ZodType<BusinessProfile>

/**
 * A customer of a business ({@link BusinessCustomer}).
 */
export const businessCustomerSchema = z.object({
  id: z.int().positive(),
  firstName: z.string(),
  lastName: z.string(),
  phone: z.string().nullable(),
  bookings: z.int().nonnegative(),
  noShows: z.int().nonnegative(),
  lastVisitAt: z.iso.datetime().nullable(),
  isBlocked: z.boolean(),
}) satisfies z.ZodType<BusinessCustomer>

/**
 * One page of the customers of a business ({@link BusinessCustomerPage}).
 */
export const businessCustomerPageSchema = z.object({
  customers: z.array(businessCustomerSchema),
  page: z.int().positive(),
  perPage: z.int().positive(),
  total: z.int().nonnegative(),
}) satisfies z.ZodType<BusinessCustomerPage>

//#endregion
