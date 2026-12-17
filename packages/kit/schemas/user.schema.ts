import { z } from 'zod'

import { USER_ROLES } from '../constants/user.constant.ts'

/**
 * A new account of any role, as an administrator or a business creates it (staff invites, seeding).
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
  role: z.enum(USER_ROLES).default('client'),
})

/**
 * Changes to a user's profile: only the fields sent are changed. Email and password have their own
 * flows (verification, reset); role and abilities are an administrator's business.
 * Unknown fields are rejected.
 *
 * @example { firstName: 'Ada', avatarUrl: null }
 */
export const updateUserSchema = z
  .strictObject({
    firstName: createUserSchema.shape.firstName,
    lastName: createUserSchema.shape.lastName,
    avatarUrl: z.url().max(2048).nullable(),
  })
  .partial()
