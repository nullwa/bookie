import { z } from 'zod'

import { BUSINESS_ROLES, STAFF_ROLES } from '../constants/user.constant.ts'
import type { Staff, StaffWithBookings, Workplace } from '../types/staff.type.ts'
import { idParamsSchema } from './api.schema.ts'
import { bookingSchema } from './booking.schema.ts'
import { businessSchema } from './business.schema.ts'
import { createUserSchema } from './user.schema.ts'

//#region Requests

/**
 * Query of `GET /staff`: the business whose staff to list.
 * The id comes as text in the URL and is read as a positive integer. Unknown parameters are rejected.
 *
 * @example { businessId: 7 }
 */
export const listStaffSchema = z.strictObject({
  businessId: idParamsSchema.shape.id,
})

/**
 * Body of `POST /staff`: the account to create for someone who works for the business `businessId`.
 * `username` is the start of the address they sign in with (`grace` for `grace@salon-yasmine.bookie`):
 * letters, digits, and `.`, `_` or `-` in between. The other rules are those of any new account.
 * Unknown fields are rejected.
 *
 * @example { businessId: 7, username: 'grace', password: 'correct horse', firstName: 'Grace', lastName: 'Hopper', role: 'staff' }
 */
export const createStaffSchema = z.strictObject({
  businessId: z.int().min(1).max(2_147_483_647),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(32)
    .regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/, 'Use letters and digits, with a dot, hyphen or underscore in between'),
  password: createUserSchema.shape.password,
  firstName: createUserSchema.shape.firstName,
  lastName: createUserSchema.shape.lastName,
  role: z.enum(STAFF_ROLES).default('staff'),
})

/**
 * Body of `PATCH /staff/:id`.
 *
 * @example { role: 'manager' }
 */
export const updateStaffSchema = z.strictObject({
  role: z.enum(STAFF_ROLES),
})

/**
 * Body of `POST /staff/:id/reset-password`: the password to give them.
 *
 * @example { password: 'a brand new passphrase' }
 */
export const resetStaffPasswordSchema = z.strictObject({
  password: createUserSchema.shape.password,
})

//#endregion

//#region Responses

/**
 * Someone who works for a business, as the API returns them ({@link Staff}).
 */
export const staffSchema = z.object({
  id: z.int().positive(),
  userId: z.int().positive(),
  businessId: z.int().positive(),
  email: z.email(),
  firstName: z.string(),
  lastName: z.string(),
  avatarUrl: z.url().nullable(),
  role: z.enum(BUSINESS_ROLES),
  isActive: z.boolean(),
  joinedAt: z.iso.datetime(),
}) satisfies z.ZodType<Staff>

/**
 * Someone just deactivated, with the bookings to come they still have ({@link StaffWithBookings}).
 */
export const staffWithBookingsSchema = staffSchema.extend({
  bookings: z.array(bookingSchema),
}) satisfies z.ZodType<StaffWithBookings>

/**
 * Where the signed-in member works ({@link Workplace}).
 */
export const workplaceSchema = z.object({
  staff: staffSchema,
  business: businessSchema,
}) satisfies z.ZodType<Workplace>

//#endregion
