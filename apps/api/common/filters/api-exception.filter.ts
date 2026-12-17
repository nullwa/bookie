import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common'
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common'
import { API_ERRORS } from '@bookie/kit'
import type { ApiError, ApiErrorCode, ApiErrorDetail } from '@bookie/kit'
import type { Response } from 'express'

import { ApiException } from '@/common/exceptions/api.exception'
import { ValidationException } from '@/common/exceptions/validation.exception'

/**
 * Registered globally: every error leaves the API as an ApiError (see @bookie/kit).
 * - ApiException (our code): its code, status and message; ValidationException adds the issues.
 * - Other HttpException (thrown by Nest or a library: 404 route, 429...): a code guessed from its
 *   status, and its own message.
 * - Express's own errors (malformed JSON, body too large...): Nest wraps them in an HttpException;
 *   they get the default message of their code, since theirs are technical ("Unexpected EOF").
 * - Anything else is a bug: logged with its stack, answered as INTERNAL_ERROR that reveals nothing.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name)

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
  if (exception instanceof ApiException) {
    const detail: ApiErrorDetail = { status: exception.getStatus(), code: exception.code, message: exception.message }
    return exception instanceof ValidationException ? { ...detail, issues: exception.issues } : detail
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus()
    const code = codeFor(status)
    const message = isFromExpress(exception) ? API_ERRORS[code] : (messageOf(exception.getResponse()) ?? exception.message)
    return { status, code, message }
  }

  return { status: HttpStatus.INTERNAL_SERVER_ERROR, code: 'INTERNAL_ERROR', message: API_ERRORS.INTERNAL_ERROR }
}

/** Code for an HttpException that doesn't carry one (Nest's or a library's), from its status. */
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
