import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common'
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common'
import { API_ERRORS } from '@bookie/kit'
import type { ApiError, ApiErrorCode, ApiErrorDetail } from '@bookie/kit'
import type { Response } from 'express'

import { ValidationException } from '@/common/exceptions/validation.exception'

/**
 * Registered globally: every error leaves the API as an ApiError (see @bookie/kit).
 * - ValidationException: VALIDATION_FAILED with the issues per field.
 * - HttpException (thrown by our code or Nest: 404, 429...): its status and its own message.
 * - Express's own errors (malformed JSON, body too large...): Nest wraps them in an HttpException;
 *   they get the default message of their code, since theirs are technical ("Unexpected EOF").
 * - Anything else is a bug: logged with its stack, answered as a 500 that reveals nothing.
 * Default messages come from API_ERRORS (see @bookie/kit).
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name)

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>()
    const error = toErrorDetail(exception)

    if (error.status >= 500) {
      this.logger.error(exception instanceof Error ? (exception.stack ?? exception.message) : exception)
    }

    const body: ApiError = { success: false, error }
    response.status(error.status).json(body)
  }
}

function toErrorDetail(exception: unknown): ApiErrorDetail {
  if (exception instanceof ValidationException) {
    return {
      status: exception.getStatus(),
      code: 'VALIDATION_FAILED',
      message: exception.message,
      issues: exception.issues,
    }
  }

  if (exception instanceof HttpException) {
    const message = isFromExpress(exception) ? undefined : (messageOf(exception.getResponse()) ?? exception.message)
    return detail(exception.getStatus(), message)
  }

  return detail(HttpStatus.INTERNAL_SERVER_ERROR)
}

/** Without a message, the default one for the status's code. */
function detail(status: number, message?: string): ApiErrorDetail {
  const code = codeFor(status)
  return { status, code, message: message ?? API_ERRORS[code] }
}

/** Default code for a status. Throw an exception carrying its own code for business cases. */
function codeFor(status: number): ApiErrorCode {
  switch (status) {
    case HttpStatus.UNAUTHORIZED:
      return 'UNAUTHORIZED'
    case HttpStatus.FORBIDDEN:
      return 'FORBIDDEN'
    case HttpStatus.NOT_FOUND:
      return 'NOT_FOUND'
    case HttpStatus.CONFLICT:
      return 'CONFLICT'
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'TOO_MANY_REQUESTS'
    default:
      return status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST'
  }
}

/** Nest's built-in exceptions respond with `{ message }`, where message can be a string or a list. */
function messageOf(response: string | object): string | undefined {
  if (typeof response === 'string') return response
  if ('message' in response) {
    const { message } = response
    if (typeof message === 'string') return message
    if (Array.isArray(message)) return message.join('; ')
  }
  return undefined
}

/** Nest keeps the Express error it wrapped as `cause`; Express errors carry a numeric `status`. */
function isFromExpress(exception: HttpException): boolean {
  const { cause } = exception
  return cause instanceof Error && typeof (cause as { status?: unknown }).status === 'number'
}
