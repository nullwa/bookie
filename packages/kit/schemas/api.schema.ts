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
 * The page of a list, from `1`, the first unless given.
 * It comes as text in the URL and is read as a positive integer.
 */
export const pageSchema = z.coerce.number().int().min(1).max(10_000).default(1)

/**
 * Words to look for in a list. Leave the parameter out for all of it.
 *
 * @example 'massage'
 */
export const searchSchema = z.string().trim().min(1).max(100).optional()

/**
 * A phone number in a request, in the international format.
 *
 * @example '+21671123456'
 */
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{7,14}$/, 'Use the international format, e.g. +21671123456')

/**
 * A calendar date in a request, as `YYYY-MM-DD`, from 2000 to 2100.
 *
 * @example '2027-01-04'
 */
export const dateSchema = z.iso.date().refine((date) => date >= '2000-01-01' && date <= '2100-12-31', 'Must be between 2000 and 2100')

/**
 * An instant in a request, as an ISO 8601 date and time with its offset (`Z` or `+01:00`), from 2000 to 2100.
 *
 * @example '2027-01-04T14:00:00+01:00'
 */
export const instantSchema = z.iso.datetime({ offset: true }).refine((instant) => instant >= '2000' && instant < '2101', 'Must be between 2000 and 2100')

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
