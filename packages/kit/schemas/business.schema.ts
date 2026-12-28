import { z } from 'zod'

import { CURRENCIES } from '../constants/currency.constant.ts'
import type { Business } from '../types/business.type.ts'
import { isTimeZone } from '../utils/is-time-zone.util.ts'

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
  phone: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/, 'Use the international format, e.g. +21671123456')
    .nullable()
    .default(null),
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
