/**
 * Every error code the API can answer with, mapped to its default message for people.
 * - The API sends one of these codes in every error response, with the default message unless it
 *   has a more specific one (e.g. `'Booking not found'` rather than `'This resource does not exist.'`).
 * - The web app switches on the code. It can show the message as is, or its own text per code
 *   (e.g. to translate it).
 *
 * To add a business case, add one entry; {@link ApiErrorCode} picks it up.
 *
 * @example
 * SLOT_TAKEN: 'This time slot is no longer available.',
 *
 * @see ApiErrorDetail for the error body that carries the code and message.
 */
export const API_ERRORS = {
  BAD_REQUEST: 'The request is invalid.',
  VALIDATION_FAILED: 'Some fields are invalid.',
  UNAUTHORIZED: 'You need to sign in.',
  FORBIDDEN: 'You are not allowed to do this.',
  NOT_FOUND: 'This resource does not exist.',
  CONFLICT: 'This conflicts with existing data.',
  TOO_MANY_REQUESTS: 'Too many requests, try again later.',
  INTERNAL_ERROR: 'Something went wrong on our side, try again later.',
} as const
