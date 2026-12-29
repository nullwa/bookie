/**
 * Every error code the API can answer with, mapped to its HTTP status and its default message for people.
 * - The API sends one of these codes in every error response, with the default message unless it
 *   has a more specific one (e.g. `'Booking not found'` rather than `'This resource does not exist.'`).
 * - The web app switches on the code. It can show the message as is, or its own text per code
 *   (e.g. to translate it).
 *
 * To add a business case, add one entry with both fields; `ApiErrorCode` picks it up.
 *
 * @example
 * PAYMENT_REFUSED: { status: 402, message: 'The payment was refused.' },
 *
 * @see ApiErrorDetail for the error body that carries the code and message.
 */
export const API_ERRORS = {
  BAD_REQUEST: { status: 400, message: 'The request is invalid.' },
  VALIDATION_FAILED: { status: 400, message: 'Some fields are invalid.' },
  UNAUTHORIZED: { status: 401, message: 'You need to sign in.' },
  WRONG_PASSWORD: { status: 400, message: 'The current password is wrong.' },
  INVALID_CREDENTIALS: { status: 401, message: 'Invalid email or password.' },
  PASSWORD_NOT_SET: { status: 401, message: 'This account signs in with Google. Sign in with Google, or set a password with the link we just emailed you.' },
  GOOGLE_SIGN_IN_FAILED: { status: 401, message: 'Google sign-in failed, try again.' },
  GOOGLE_ACCOUNT_CONFLICT: { status: 409, message: 'This email address is linked to another Google account.' },
  TOKEN_EXPIRED: { status: 401, message: 'Your sign-in has expired.' },
  FORBIDDEN: { status: 403, message: 'You are not allowed to do this.' },
  ACCOUNT_DEACTIVATED: { status: 403, message: 'This account has been deactivated.' },
  RESET_TOKEN_INVALID: { status: 400, message: 'This password reset link has expired or was already used. Ask for a new one.' },
  EMAIL_NOT_VERIFIED: { status: 403, message: 'Verify your email address before signing in: check your inbox for the link.' },
  NOT_FOUND: { status: 404, message: 'This resource does not exist.' },
  CONFLICT: { status: 409, message: 'This conflicts with existing data.' },
  EMAIL_ALREADY_USED: { status: 409, message: 'An account already exists with this email.' },
  PHONE_ALREADY_USED: { status: 409, message: 'An account already exists with this phone number.' },
  PHONE_REQUIRED: { status: 409, message: 'Add your phone number to your profile to book: the business needs it to reach you.' },
  SLOT_TAKEN: { status: 409, message: 'This time slot is no longer available.' },
  BOOKING_LIMIT_REACHED: { status: 409, message: 'You already have as many bookings to come as you can in this business. Contact it to book more.' },
  CUSTOMER_BLOCKED: { status: 403, message: "This business doesn't take your bookings online. Contact it directly." },
  BUSINESS_LIMIT_REACHED: { status: 409, message: "Your plan doesn't allow another business. Move to the Enterprise plan to add more." },
  PHOTO_LIMIT_REACHED: { status: 409, message: 'This business has as many photos as it can. Delete one first.' },
  PICTURE_INVALID: { status: 400, message: 'Send a JPEG, PNG or WebP picture of 5 MB at most.' },
  CURRENCY_LOCKED: { status: 409, message: "The currency can't change once the business has services: their prices are in it." },
  TOO_MANY_REQUESTS: { status: 429, message: 'Too many requests, try again later.' },
  INTERNAL_ERROR: { status: 500, message: 'Something went wrong on our side, try again later.' },
} as const satisfies Record<string, { status: number; message: string }>
