import { z } from 'zod'

import { REGISTRABLE_ROLES } from '../constants/user.constant.ts'

/**
 * Body of `POST /auth/register`. Unknown fields are rejected.
 *
 * @example { email: 'ada@example.com', password: 'correct horse', firstName: 'Ada', lastName: 'Lovelace', role: 'client' }
 */
export const registerSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(8).max(128),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  role: z.enum(REGISTRABLE_ROLES).default('client'),
})

export type RegisterInput = z.infer<typeof registerSchema>
