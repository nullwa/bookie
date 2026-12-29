import { z } from 'zod'

import type { BusinessWithStaff } from '../types/business.type.ts'
import { businessPhotoSchema, businessSchema } from './business.schema.ts'
import { staffSchema } from './staff.schema.ts'

/**
 * A business with the people who work for it, as the API returns it ({@link BusinessWithStaff}).
 * It has its own file because `staff.schema.ts` already imports `business.schema.ts`.
 */
export const businessWithStaffSchema = businessSchema.extend({
  photos: z.array(businessPhotoSchema),
  staff: staffSchema.array(),
}) satisfies z.ZodType<BusinessWithStaff>
