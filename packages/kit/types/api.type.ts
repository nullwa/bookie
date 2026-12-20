import type { API_ERRORS } from '../constants/api-error.constant.ts'

/**
 * Identifies what went wrong in a failed request.
 * Stable: the web app can switch on it. One of the keys of {@link API_ERRORS}; add a code there and this type follows.
 *
 * @example 'NOT_FOUND'
 */
export type ApiErrorCode = keyof typeof API_ERRORS

/**
 * One invalid field of a request, sent in {@link ApiErrorDetail#issues} when validation fails.
 *
 * @example { path: 'email', message: 'Invalid email address' }
 */
export interface ApiValidationIssue {
  path: string
  message: string
}

/**
 * What went wrong in a failed request: the `error` of an {@link ApiError}.
 *
 * @example
 * {
 *   status: 400,
 *   code: 'VALIDATION_FAILED',
 *   message: 'Some fields are invalid.',
 *   issues: [{ path: 'email', message: 'Invalid email address' }]
 * }
 */
export interface ApiErrorDetail {
  status: number
  code: ApiErrorCode
  message: string
  issues?: ApiValidationIssue[]
}

/**
 * Body of every successful response.
 *
 * @template T Type of the data the endpoint returns.
 *
 * @example { success: true, data: { id: 'b_1', startsAt: '2026-12-18T09:00:00Z' } }
 */
export interface ApiSuccess<T = unknown> {
  success: true
  data: T
}

/**
 * Body of every error response.
 * Whatever the cause: invalid input, missing resource, rate limit, server bug...
 *
 * @example { success: false, error: { status: 404, code: 'NOT_FOUND', message: 'Booking not found' } }
 */
export interface ApiError {
  success: false
  error: ApiErrorDetail
}

/**
 * Body of any response from the API.
 * Check `success` to know which one you have: TypeScript then knows whether `data` or `error` is there.
 *
 * @template T Type of the data the endpoint returns on success.
 *
 * @example
 * const res: ApiResponse<Booking> = await response.json()
 * if (!res.success) {
 *   return showError(res.error.message)
 * }
 * render(res.data)
 */
export type ApiResponse<T = unknown> = ApiSuccess<T> | ApiError
