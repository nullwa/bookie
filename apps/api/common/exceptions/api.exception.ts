import { HttpException, HttpStatus } from '@nestjs/common'

import { API_ERRORS } from '@bookie/kit'
import type { ApiErrorCode } from '@bookie/kit'

/**
 * HTTP status of each error code. Typed against every code of API_ERRORS: adding a code to
 * @bookie/kit without a status here fails the type check.
 */
export const API_ERROR_STATUS: Record<ApiErrorCode, HttpStatus> = {
  BAD_REQUEST: HttpStatus.BAD_REQUEST,
  VALIDATION_FAILED: HttpStatus.BAD_REQUEST,
  UNAUTHORIZED: HttpStatus.UNAUTHORIZED,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  CONFLICT: HttpStatus.CONFLICT,
  TOO_MANY_REQUESTS: HttpStatus.TOO_MANY_REQUESTS,
  INTERNAL_ERROR: HttpStatus.INTERNAL_SERVER_ERROR,
}

/**
 * The error to throw from our code: a code from @bookie/kit, its status, and its default message
 * unless a more specific one is given.
 *
 * @example
 * throw new ApiException('NOT_FOUND', 'Booking not found')
 * throw new ApiException('CONFLICT', 'This email is already in use')
 */
export class ApiException extends HttpException {
  constructor(
    readonly code: ApiErrorCode,
    message: string = API_ERRORS[code]
  ) {
    super(message, API_ERROR_STATUS[code])
  }
}
