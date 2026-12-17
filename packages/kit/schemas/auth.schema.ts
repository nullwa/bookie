import { z } from 'zod'

import { REGISTRABLE_ROLES } from '../constants/user.constant.ts'
import { createUserSchema } from './user.schema.ts'

/**
 * Body of `POST /auth/register`: a new user (createUserSchema), whose role can only be one anyone
 * may pick. Unknown fields are rejected.
 *
 * @example { email: 'ada@example.com', password: 'correct horse', firstName: 'Ada', lastName: 'Lovelace', role: 'client' }
 */
export const registerSchema = createUserSchema.extend({
  role: z.enum(REGISTRABLE_ROLES).default('client'),
})

/**
 * Body of `POST /auth/login`. The email is normalized like at registration; the password is only
 * bounded, since its rules are checked when it's set, not when it's typed.
 *
 * @example { email: 'ada@example.com', password: 'correct horse' }
 */
export const loginSchema = z.strictObject({
  email: createUserSchema.shape.email,
  password: z.string().min(1).max(128),
})

/**
 * Body of `POST /auth/refresh` and `POST /auth/logout`: the refresh token login (or the last refresh) gave.
 *
 * @example { refreshToken: 'eyJhbGciOi...' }
 */
export const refreshTokenSchema = z.strictObject({
  refreshToken: z.string().min(1).max(2048),
})
