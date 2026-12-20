import { z } from 'zod'

import { API_ERRORS } from '../constants/api-error.constant.ts'
import type { ApiError, ApiErrorCode } from '../types/api.type.ts'

/**
 * Route parameters of a route about one record, e.g. `/users/:id`.
 * The id comes as text in the URL and is read as a positive integer. Unknown parameters are rejected.
 *
 * @example { id: 7 }
 */
export const idParamsSchema = z.strictObject({
  id: z.coerce.number().int().positive(),
})

/**
 * The body of every successful response (`ApiSuccess`), around the data a route returns.
 * Not checked against `ApiSuccess` with `satisfies`: TypeScript can't check it for a generic `data`.
 *
 * @param data The schema of the route's data.
 * @returns The schema of `{ success: true, data }`.
 * @example apiSuccessSchema(userSchema) // { success: true, data: User }
 */
export const apiSuccessSchema = <T extends z.ZodType>(data: T) => z.object({ success: z.literal(true), data })

/**
 * The body of every error response ({@link ApiError}).
 */
export const apiErrorSchema = z.object({
  success: z.literal(false),
  error: z.object({
    status: z.int(),
    code: z.enum(Object.keys(API_ERRORS) as [ApiErrorCode, ...ApiErrorCode[]]),
    message: z.string(),
    issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
}) satisfies z.ZodType<ApiError>
