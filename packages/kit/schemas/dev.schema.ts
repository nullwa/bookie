import { z } from 'zod'

import type { SeedResponse } from '../types/dev.type.ts'

/**
 * What `POST /dev/seed` returns ({@link SeedResponse}).
 */
export const seedResponseSchema = z.object({
  users: z.int().nonnegative(),
  businesses: z.int().nonnegative(),
  services: z.int().nonnegative(),
  password: z.string(),
  accounts: z.array(z.email()),
}) satisfies z.ZodType<SeedResponse>
