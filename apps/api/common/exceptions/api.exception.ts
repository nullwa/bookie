import { HttpException } from '@nestjs/common'

import { API_ERRORS } from '@bookie/kit'
import type { ApiErrorCode } from '@bookie/kit'

/**
 * The error to throw from our code: a code from @bookie/kit, with the status and default message
 * API_ERRORS gives it, unless a more specific message is given.
 *
 * @example
 * throw new ApiException('NOT_FOUND', 'Booking not found')
 * throw new ApiException('CONFLICT', 'This email is already in use')
 */
export class ApiException extends HttpException {
  constructor(
    readonly code: ApiErrorCode,
    message: string = API_ERRORS[code].message
  ) {
    super(message, API_ERRORS[code].status)
  }
}
