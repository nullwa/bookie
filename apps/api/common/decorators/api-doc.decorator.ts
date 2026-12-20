import { HttpStatus, applyDecorators } from '@nestjs/common'
import { ApiExtension, ApiOperation, ApiResponse } from '@nestjs/swagger'
import { z } from 'zod'

import { apiSuccessSchema } from '@bookie/kit'
import type { ApiErrorCode } from '@bookie/kit'

/**
 * Documents a route in the API docs: what it does, what it returns, and the errors it answers.
 * List only the route's own errors: `setupDocs` adds those every route shares (`TOO_MANY_REQUESTS`,
 * `INTERNAL_ERROR`, `VALIDATION_FAILED` with a body, `UNAUTHORIZED` and `TOKEN_EXPIRED` without
 * `@Public()`).
 *
 * @param options.summary Short title of the route.
 * @param options.description What the route does, for people reading the docs.
 * @param options.status Status of a success; `200` unless set.
 * @param options.response Schema of the success `data` (from `@bookie/kit`), wrapped in an `ApiSuccess`;
 * nothing means `data: null`.
 * @param options.errors The route's own error codes.
 * @example
 * @ApiDoc({ summary: 'Sign in', response: authResponseSchema, errors: ['INVALID_CREDENTIALS'] })
 */
export const ApiDoc = ({ summary, description, status = HttpStatus.OK, response = z.null(), errors = [] }: { summary: string; description?: string; status?: HttpStatus; response?: z.ZodType; errors?: ApiErrorCode[] }) =>
  applyDecorators(ApiOperation({ summary, description }), ApiResponse({ status, description: 'Success', schema: z.toJSONSchema(apiSuccessSchema(response), { target: 'openapi-3.0' }) as object }), ApiExtension('x-api-errors', errors))
