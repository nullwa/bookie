import { z } from 'zod'

import { PLANS } from '../constants/plan.constant.ts'
import { ABILITIES, USER_ROLES } from '../constants/user.constant.ts'
import type { User } from '../types/user.type.ts'
import { phoneSchema } from './api.schema.ts'

/**
 * A new account of any role, as `db:admin` and the seeds create it.
 * The field rules here are the ones every user form shares: `registerSchema` reuses them.
 * Unknown fields are rejected.
 *
 * @example { email: 'grace@example.com', password: 'correct horse', firstName: 'Grace', lastName: 'Hopper', role: 'staff' }
 */
export const createUserSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(8).max(128),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  phone: phoneSchema.optional(),
  role: z.enum(USER_ROLES).default('client'),
})

/**
 * Body of `PATCH /users/me`: changes to the user's own profile. Only the fields sent are changed.
 * `avatarUrl` is an `http(s)` address, or `null` for no picture. `phone` is `null` for no number.
 *
 * Email and password have their own flows (verification, reset); role and abilities are an
 * administrator's business. Unknown fields are rejected.
 *
 * @example { firstName: 'Ada', avatarUrl: null }
 */
export const updateUserSchema = z
  .strictObject({
    firstName: createUserSchema.shape.firstName,
    lastName: createUserSchema.shape.lastName,
    phone: phoneSchema.nullable(),
    avatarUrl: z.url({ protocol: /^https?$/, error: 'must be an http(s) URL' }).max(2048).nullable(),
  })
  .partial()

/**
 * Body of `PATCH /users/:id/plan`: the plan to put an owner on.
 * Unknown fields are rejected.
 *
 * @example { plan: 'enterprise' }
 */
export const updatePlanSchema = z.strictObject({
  plan: z.enum(PLANS),
})

/**
 * A user as the API returns it ({@link User}): every column but the password and internal bookkeeping.
 * Dates are ISO 8601 strings.
 */
export const userSchema = z.object({
  id: z.int().positive(),
  email: z.email(),
  firstName: z.string(),
  lastName: z.string(),
  phone: z.string().nullable(),
  role: z.enum(USER_ROLES),
  abilities: z.array(z.enum(ABILITIES)),
  plan: z.enum(PLANS),
  avatarUrl: z.url().nullable(),
  googleId: z.string().nullable(),
  emailVerifiedAt: z.iso.datetime().nullable(),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
}) satisfies z.ZodType<User>
