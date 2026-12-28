import { z } from 'zod'

import { REGISTRABLE_ROLES } from '../constants/user.constant.ts'
import type { AuthResponse, AuthTokens, Session } from '../types/auth.type.ts'
import { isStaffEmail } from '../utils/staff-email.util.ts'
import { createUserSchema, userSchema } from './user.schema.ts'

/**
 * Body of `POST /auth/register`.
 * A new user ({@link createUserSchema}) whose role can only be one anyone may pick
 * ({@link REGISTRABLE_ROLES}), and whose address isn't a staff account's. A client must give a phone
 * number, which businesses reach them on; an owner may. Unknown fields are rejected.
 *
 * @example { email: 'ada@example.com', password: 'correct horse', firstName: 'Ada', lastName: 'Lovelace', phone: '+21620123456', role: 'client' }
 */
export const registerSchema = createUserSchema
  .extend({
    email: createUserSchema.shape.email.refine((email) => !isStaffEmail(email), 'Use an address you can receive emails at'),
    role: z.enum(REGISTRABLE_ROLES).default('client'),
  })
  .refine(({ role, phone }) => role !== 'client' || phone !== undefined, {
    path: ['phone'],
    error: 'A phone number is required',
    // Checked even if other fields are invalid, so a form shows every problem at once.
    when: ({ value }) => typeof value === 'object' && value !== null,
  })

/**
 * Body of `POST /auth/login`.
 * The email is normalized like at registration; the password is only bounded, since its rules are
 * checked when it's set, not when it's typed.
 *
 * @example { email: 'ada@example.com', password: 'correct horse' }
 */
export const loginSchema = z.strictObject({
  email: createUserSchema.shape.email,
  password: z.string().min(1).max(128),
})

/**
 * Body of `POST /auth/refresh` and `POST /auth/logout`.
 * The refresh token sign-in or the last refresh gave.
 *
 * @example { refreshToken: 'eyJhbGciOi...' }
 */
export const refreshTokenSchema = z.strictObject({
  refreshToken: z.string().min(1).max(2048),
})

/**
 * Body of `POST /auth/resend-verification`.
 * The address to send a new verification link to, normalized like at registration.
 *
 * @example { email: 'ada@example.com' }
 */
export const resendVerificationSchema = z.strictObject({
  email: createUserSchema.shape.email,
})

/**
 * Body of `POST /auth/forgot-password`.
 * The address of the account whose password is forgotten, normalized like at registration.
 *
 * @example { email: 'ada@example.com' }
 */
export const forgotPasswordSchema = z.strictObject({
  email: createUserSchema.shape.email,
})

/**
 * Body of `POST /auth/reset-password`.
 * The token from the reset link, and the new password, with the same rules as at registration.
 *
 * @example { token: 'eyJhbGciOi...', password: 'correct horse battery' }
 */
export const resetPasswordSchema = z.strictObject({
  token: z.string().min(1).max(2048),
  password: createUserSchema.shape.password,
})

/**
 * Body of `POST /auth/change-password`.
 * The current password, only bounded like at sign-in, and the new one, with the rules of registration.
 *
 * @example { currentPassword: 'correct horse battery', password: 'a brand new passphrase' }
 */
export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(128),
  password: createUserSchema.shape.password,
})

/**
 * Body of `POST /auth/delete-account`.
 * The current password, only bounded like at sign-in, to prove it's the account's owner who asks.
 *
 * @example { password: 'correct horse battery' }
 */
export const deleteAccountSchema = z.strictObject({
  password: z.string().min(1).max(128),
})

/**
 * A pair of tokens ({@link AuthTokens}).
 */
export const authTokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
}) satisfies z.ZodType<AuthTokens>

/**
 * What login and refresh return ({@link AuthResponse}).
 * A new pair of tokens, and the signed-in user.
 */
export const authResponseSchema = authTokensSchema.extend({ user: userSchema }) satisfies z.ZodType<AuthResponse>

/**
 * A device the user is signed in on ({@link Session}), as `GET /auth/sessions` lists it.
 */
export const sessionSchema = z.object({
  id: z.int().positive(),
  userAgent: z.string().nullable(),
  ip: z.string().nullable(),
  createdAt: z.iso.datetime(),
  lastUsedAt: z.iso.datetime(),
  current: z.boolean(),
}) satisfies z.ZodType<Session>
