import { Catch, HttpException, HttpStatus, Logger } from '@nestjs/common'
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common'
import type { Response } from 'express'
import { DatabaseError } from 'pg'
import { QueryFailedError } from 'typeorm'

import { API_ERRORS, PG_CONSTRAINT_ERRORS, PG_ERRORS } from '@bookie/kit'
import type { ApiError, ApiErrorCode, ApiErrorDetail } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { ValidationException } from '@/common/exceptions/validation.exception'

/**
 * Registered globally: every error leaves the API as an {@link ApiError}.
 * - {@link ApiException} (our code): its code, status and message; {@link ValidationException} adds
 *   the issues.
 * - Other `HttpException` (thrown by Nest or a library: 404 route, 429...): a code guessed from its
 *   status, and its own message.
 * - Express's own errors (malformed JSON, body too large...): Nest wraps them in an `HttpException`;
 *   they get the default message of their code, since theirs are technical ("Unexpected EOF").
 * - Postgres rejecting bad data (duplicate, missing reference, invalid value): the code of the
 *   violated constraint in {@link PG_CONSTRAINT_ERRORS} (e.g. `EMAIL_ALREADY_USED`), else the one
 *   {@link PG_ERRORS} gives (e.g. `CONFLICT`), with its default message. Table and constraint names
 *   stay in the logs. So services don't catch database errors: they let the insert fail.
 * - Anything else is a bug: logged with its stack, answered as `INTERNAL_ERROR` that reveals nothing.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly _logger = new Logger(ApiExceptionFilter.name)

  /**
   * Answers the request with the error body, and logs what deserves a look.
   *
   * @param exception Whatever was thrown.
   * @param host The current request and response.
   */
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>()
    const error = toErrorDetail(exception)

    if (error.status >= 500) {
      this._logger.error(exception instanceof Error ? (exception.stack ?? exception.message) : exception)
    } else {
      // A 4xx from the database without its own code usually means input the API should have
      // validated: worth a look. A known constraint (a taken email) is a normal answer.
      const pg = postgresErrorOf(exception)
      if (pg && !constraintCode(pg)) this._logger.warn(`Postgres ${pg.code} (${pg.constraint ?? pg.column ?? 'no constraint'}): ${pg.message}`)
    }

    const body: ApiError = { success: false, error }
    response.status(error.status).json(body)
  }
}

/** #region Parsers and helpers */

/**
 * The error body's `error` for whatever was thrown (see {@link ApiExceptionFilter} for the rules).
 *
 * @param exception Whatever was thrown.
 * @returns Its status, code and message, and the issues of a {@link ValidationException}.
 */
function toErrorDetail(exception: unknown): ApiErrorDetail {
  if (exception instanceof ApiException) {
    const detail: ApiErrorDetail = { status: exception.getStatus(), code: exception.code, message: exception.message }
    return exception instanceof ValidationException ? { ...detail, issues: exception.issues } : detail
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus()
    const code = codeFor(status)
    const message = isFromExpress(exception) ? API_ERRORS[code].message : (messageOf(exception.getResponse()) ?? exception.message)
    return { status, code, message }
  }

  const pg = postgresErrorOf(exception)
  const code = pg && (constraintCode(pg) ?? Object.values(PG_ERRORS).find(({ code }) => code === pg.code)?.apiError)
  if (code) {
    return { status: API_ERRORS[code].status, code, message: API_ERRORS[code].message }
  }

  const { status, message } = API_ERRORS.INTERNAL_ERROR
  return { status, code: 'INTERNAL_ERROR', message }
}

/**
 * The Postgres error behind an exception.
 * Follows the whole chain: TypeORM wraps it as `driverError`, other code as `cause`, and a raw pg query
 * throws it directly.
 *
 * @param exception Whatever was thrown.
 * @returns The Postgres error, or `undefined` if there is none.
 */
function postgresErrorOf(exception: unknown): DatabaseError | undefined {
  const seen = new Set<unknown>()
  let current = exception

  while (current instanceof Error && !seen.has(current)) {
    if (current instanceof DatabaseError) return current
    seen.add(current)
    current = current instanceof QueryFailedError ? current.driverError : current.cause
  }
  return undefined
}

/**
 * The precise code of the violated constraint.
 *
 * @param pg The Postgres error.
 * @returns Its code in {@link PG_CONSTRAINT_ERRORS}, or `undefined` if the constraint has none.
 */
function constraintCode(pg: DatabaseError): ApiErrorCode | undefined {
  return pg.constraint && pg.constraint in PG_CONSTRAINT_ERRORS ? PG_CONSTRAINT_ERRORS[pg.constraint as keyof typeof PG_CONSTRAINT_ERRORS] : undefined
}

/**
 * The code of an `HttpException` that doesn't carry one (Nest's or a library's), from its status.
 *
 * @param status The exception's HTTP status.
 * @returns The matching code; `INTERNAL_ERROR` for any 5xx, `BAD_REQUEST` for any other 4xx.
 */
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

/**
 * The message of an `HttpException`'s response.
 * Nest's built-in exceptions respond with `{ message }`, where `message` can be a string or a list.
 *
 * @param response What `getResponse()` gave.
 * @returns The message, a list joined with `; `, or `undefined` if there is none.
 */
function messageOf(response: string | object): string | undefined {
  if (typeof response === 'string') return response
  if ('message' in response) {
    const { message } = response
    if (typeof message === 'string') return message
    if (Array.isArray(message)) return message.join('; ')
  }
  return undefined
}

/**
 * Whether Nest wrapped one of Express's own errors in this exception.
 * Nest keeps the Express error as `cause`. Express's body parser errors carry a numeric `status` and a
 * string `type` (e.g. `'entity.parse.failed'`); requiring both keeps other libraries' errors that only
 * have a `status` (HTTP clients) from losing their message.
 *
 * @param exception The exception to check.
 * @returns `true` for an Express error.
 */
function isFromExpress(exception: HttpException): boolean {
  const { cause } = exception
  if (!(cause instanceof Error)) return false
  const { status, type } = cause as { status?: unknown; type?: unknown }
  return typeof status === 'number' && typeof type === 'string'
}

/** #endregion */
