import type { ApiErrorCode } from '../types/api.type.ts'

/**
 * The Postgres errors the API answers as a client error.
 * Each has its SQLSTATE code and the `API_ERRORS` code the client gets instead. The client never
 * sees the Postgres code, nor the table or constraint names: they stay in the API's logs. Any other
 * Postgres error (connection lost, syntax error in our SQL...) is a server fault: `INTERNAL_ERROR`.
 *
 * Codes: https://www.postgresql.org/docs/current/errcodes-appendix.html
 *
 * @example
 * LOCK_NOT_AVAILABLE: { code: '55P03', apiError: 'CONFLICT' },
 */
export const PG_ERRORS = {
  UNIQUE_VIOLATION: { code: '23505', apiError: 'CONFLICT' },
  EXCLUSION_VIOLATION: { code: '23P01', apiError: 'CONFLICT' },
  FOREIGN_KEY_VIOLATION: { code: '23503', apiError: 'CONFLICT' },
  NOT_NULL_VIOLATION: { code: '23502', apiError: 'BAD_REQUEST' },
  CHECK_VIOLATION: { code: '23514', apiError: 'BAD_REQUEST' },
  INVALID_TEXT_REPRESENTATION: { code: '22P02', apiError: 'BAD_REQUEST' },
  STRING_DATA_RIGHT_TRUNCATION: { code: '22001', apiError: 'BAD_REQUEST' },
  NUMERIC_VALUE_OUT_OF_RANGE: { code: '22003', apiError: 'BAD_REQUEST' },
  INVALID_DATETIME_FORMAT: { code: '22007', apiError: 'BAD_REQUEST' },
  DATETIME_FIELD_OVERFLOW: { code: '22008', apiError: 'BAD_REQUEST' },
} as const satisfies Record<string, { code: string; apiError: ApiErrorCode }>

/**
 * Constraints whose violation gets a more precise `API_ERRORS` code than {@link PG_ERRORS} gives.
 * Keyed by the constraint name in the database. Name the constraint in the entity
 * (`@Unique('users_email_unique', ['email'])`), then add it here.
 */
export const PG_CONSTRAINT_ERRORS = {
  users_email_unique: 'EMAIL_ALREADY_USED',
  users_phone_held_unique: 'PHONE_ALREADY_USED',
  bookings_staff_busy_until_exclusion: 'SLOT_TAKEN',
  bookings_resource_busy_until_exclusion: 'SLOT_TAKEN',
} as const satisfies Record<string, ApiErrorCode>
