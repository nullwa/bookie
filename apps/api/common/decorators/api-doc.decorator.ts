import { HttpStatus, applyDecorators } from '@nestjs/common'
import { ApiExtension, ApiOperation, ApiProduces, ApiQuery, ApiResponse } from '@nestjs/swagger'
import { z } from 'zod'

import { apiSuccessSchema } from '@bookie/kit'
import type { ApiErrorCode } from '@bookie/kit'

/**
 * Documents a route in the API docs: what it does, what it returns, and the errors it answers.
 * List only the route's own errors: `setupDocs` adds those every route shares (`TOO_MANY_REQUESTS`,
 * `INTERNAL_ERROR`, `VALIDATION_FAILED` with a body, and `UNAUTHORIZED`, `TOKEN_EXPIRED` and
 * `ACCOUNT_DEACTIVATED` without `@Public()`).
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

/**
 * Documents a route that answers with an HTML page instead of JSON, e.g. a link opened from an email.
 * No `ApiSuccess` body and no error codes: every answer is a page.
 *
 * @param options.summary Short title of the route.
 * @param options.description What the route does, for people reading the docs.
 * @param options.query Each query parameter, with its description.
 * @param options.pages What the page says, per status.
 * @example
 * @ApiPage({ summary: 'Verify an email address', query: { token: 'The token from the email.' }, pages: { 200: 'Verified.' } })
 */
export const ApiPage = ({ summary, description, query = {}, pages }: { summary: string; description: string; query?: Record<string, string>; pages: Partial<Record<HttpStatus, string>> }) =>
  applyDecorators(
    ApiOperation({ summary, description }),
    ApiProduces('text/html'),
    ...Object.entries(query).map(([name, description]) => ApiQuery({ name, description })),
    ...Object.entries(pages).map(([status, description]) => ApiResponse({ status: Number(status), description }))
  )

/**
 * Documents a route that answers with a redirect, for a browser to open (e.g. Google sign-in).
 * No JSON body either way; errors go to where it redirects, not in the response.
 *
 * @param options.summary Short title of the route.
 * @param options.description What the route does, and where it sends the browser.
 * @param options.query Each query parameter, with its description.
 * @param options.redirects Where each status sends the browser, e.g. `302`.
 * @example
 * @ApiRedirect({ summary: 'Sign in with Google', description: '…', redirects: { 302: "Google's consent screen." } })
 */
export const ApiRedirect = ({ summary, description, query = {}, redirects }: { summary: string; description: string; query?: Record<string, string>; redirects: Partial<Record<HttpStatus, string>> }) =>
  applyDecorators(
    ApiOperation({ summary, description }),
    ...Object.entries(query).map(([name, description]) => ApiQuery({ name, description })),
    ...Object.entries(redirects).map(([status, description]) => ApiResponse({ status: Number(status), description }))
  )
