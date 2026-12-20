import { HttpException } from '@nestjs/common'

import { API_ERRORS } from '@bookie/kit'
import type { ApiErrorCode } from '@bookie/kit'

/**
 * The error to throw from our code: a code from `@bookie/kit`, with its status and message.
 * The status and default message come from {@link API_ERRORS}; give a message only when it's more
 * specific.
 *
 * @example
 * throw new ApiException('NOT_FOUND', 'Booking not found')
 * throw new ApiException('CONFLICT', 'This email is already in use')
 */
export class ApiException extends HttpException {
  /**
   * Creates the error for this code.
   *
   * @param code What went wrong; the client switches on it.
   * @param message Text for people; the code's default message unless given.
   */
  constructor(
    readonly code: ApiErrorCode,
    message: string = API_ERRORS[code].message
  ) {
    super(message, API_ERRORS[code].status)
  }
}
