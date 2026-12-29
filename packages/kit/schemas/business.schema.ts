import { z } from 'zod'

import { CURRENCIES } from '../constants/currency.constant.ts'
import type { Business, BusinessPage, BusinessProfile, BusinessSummary, PublicService } from '../types/business.type.ts'
import { isTimeZone } from '../utils/is-time-zone.util.ts'
import { phoneSchema } from './api.schema.ts'
import { openingRangeSchema } from './availability.schema.ts'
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
 * the fields left out. Unknown fields are rejected.
 *
 * @example { name: 'Salon Yasmine & Co', address: null }
 */
export const updateBusinessSchema = z
  .strictObject({
    name: createBusinessSchema.shape.name,
    description: createBusinessSchema.shape.description.unwrap(),
    phone: createBusinessSchema.shape.phone.unwrap(),
    address: createBusinessSchema.shape.address.unwrap(),
    timezone: createBusinessSchema.shape.timezone.unwrap(),
    currency: createBusinessSchema.shape.currency.unwrap(),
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
  search: z.string().trim().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
})

/**
 * Route parameters of `GET /businesses/:slug`. Unknown parameters are rejected.
 *
 * @example { slug: 'salon-yasmine' }
 */
export const businessSlugParamsSchema = z.strictObject({
  slug: z.string().min(1).max(100),
})

//#endregion

//#region Responses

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
  timezone: z.string(),
  currency: z.enum(CURRENCIES),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
}) satisfies z.ZodType<Business>

/**
 * A business as anyone can see it ({@link BusinessSummary}).
 */
export const businessSummarySchema = businessSchema.pick({ id: true, name: true, slug: true, description: true, phone: true, address: true, timezone: true, currency: true }) satisfies z.ZodType<BusinessSummary>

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
  hours: z.array(openingRangeSchema),
  services: z.array(publicServiceSchema),
}) satisfies z.ZodType<BusinessProfile>

//#endregion
