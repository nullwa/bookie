import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common'
import { DrizzleQueryError } from 'drizzle-orm'
import { DatabaseError } from 'pg'
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common'
import type { Response } from 'express'

import { API_ERRORS } from '@bookie/kit'
import type { ApiError, ApiErrorCode, ApiErrorDetail } from '@bookie/kit'

import { API_ERROR_STATUS, ApiException } from '@/common/exceptions/api.exception'
import { ValidationException } from '@/common/exceptions/validation.exception'

/**
 * Registered globally: every error leaves the API as an ApiError (see @bookie/kit).
 * - ApiException (our code): its code, status and message; ValidationException adds the issues.
 * - Other HttpException (thrown by Nest or a library: 404 route, 429...): a code guessed from its
 *   status, and its own message.
 * - Express's own errors (malformed JSON, body too large...): Nest wraps them in an HttpException;
 *   they get the default message of their code, since theirs are technical ("Unexpected EOF").
 * - Postgres rejecting bad data (duplicate, missing reference, invalid value): the code from
 *   POSTGRES_ERROR_CODES with its default message. Table and constraint names stay in the logs.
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
    } else {
      // A 4xx from the database usually means input the API should have validated: worth a look.
      const pg = postgresErrorOf(exception)
      if (pg) this.logger.warn(`Postgres ${pg.code} (${pg.constraint ?? pg.column ?? 'no constraint'}): ${pg.message}`)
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

  const pgCode = postgresErrorOf(exception)?.code
  const code = pgCode ? POSTGRES_ERROR_CODES[pgCode] : undefined
  if (code) {
    return { status: API_ERROR_STATUS[code], code, message: API_ERRORS[code] }
  }

  return { status: HttpStatus.INTERNAL_SERVER_ERROR, code: 'INTERNAL_ERROR', message: API_ERRORS.INTERNAL_ERROR }
}

/**
 * Postgres errors caused by the data a client sent, and the code they get. Any other Postgres
 * error (connection lost, syntax error in our SQL...) is a server fault: INTERNAL_ERROR.
 * Codes: https://www.postgresql.org/docs/current/errcodes-appendix.html
 *
 * For a specific message (e.g. 'This email is already in use'), catch the case in the service and
 * throw an ApiException instead.
 */
const POSTGRES_ERROR_CODES: Partial<Record<string, ApiErrorCode>> = {
  '23505': 'CONFLICT', // unique_violation: e.g. an email already in use
  '23503': 'CONFLICT', // foreign_key_violation: a referenced row is missing, or still referenced
  '23502': 'BAD_REQUEST', // not_null_violation
  '23514': 'BAD_REQUEST', // check_violation
  '22P02': 'BAD_REQUEST', // invalid_text_representation: e.g. 'abc' as a uuid or an enum
  '22001': 'BAD_REQUEST', // string_data_right_truncation: value too long for the column
  '22003': 'BAD_REQUEST', // numeric_value_out_of_range
  '22007': 'BAD_REQUEST', // invalid_datetime_format
  '22008': 'BAD_REQUEST', // datetime_field_overflow
}

/** The Postgres error behind an exception: Drizzle wraps it as `cause`; a raw pool query throws it. */
function postgresErrorOf(exception: unknown): DatabaseError | undefined {
  if (exception instanceof DrizzleQueryError && exception.cause instanceof DatabaseError) return exception.cause
  if (exception instanceof DatabaseError) return exception
  return undefined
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
