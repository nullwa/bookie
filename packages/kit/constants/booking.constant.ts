/**
 * Where a booking is.
 * - `pending`: made by a client, until someone of the business confirms or cancels it. The time is taken.
 * - `confirmed`: by the business, or made by it.
 * - `completed`: it's over, or the business said the customer came.
 * - `no_show`: the business said the customer didn't come. What is left of the time is free again.
 * - `cancelled`: by the client or the business. The time is free again.
 */
export const BOOKING_STATUSES = ['pending', 'confirmed', 'completed', 'no_show', 'cancelled'] as const

/**
 * How often a business is reminded of a booking it hasn't confirmed, in seconds.
 * More often once it starts within that time: every {@link BOOKING_SOON_REMINDER_INTERVAL}.
 */
export const BOOKING_REMINDER_INTERVAL = 24 * 60 * 60

/**
 * How often a business is reminded of a booking it hasn't confirmed that starts within
 * {@link BOOKING_REMINDER_INTERVAL}, in seconds. It is also reminded {@link BOOKING_CHANGE_NOTICE} before the start.
 */
export const BOOKING_SOON_REMINDER_INTERVAL = 3 * 60 * 60

/**
 * How long before a booking starts its customer can no longer move or cancel it, in seconds.
 * The business still can, until it starts. A booking nobody has taken goes then to whoever holds its time.
 */
export const BOOKING_CHANGE_NOTICE = 2 * 60 * 60

/**
 * How long after booking its customer can still cancel it, however soon it starts, in seconds.
 * For a mistake made in the last {@link BOOKING_CHANGE_NOTICE}. Only to cancel, not to move.
 */
export const BOOKING_CANCEL_GRACE = 10 * 60

/**
 * How far ahead a client can book, in seconds: about 3 months. The business has no limit.
 */
export const BOOKING_MAX_AHEAD = 90 * 24 * 60 * 60

/**
 * How many bookings to come a client can have in one business. Those the business makes for them count, but
 * the business itself has no limit.
 */
export const BOOKING_MAX_UPCOMING = 5

/**
 * How many bookings `GET /bookings` gives per page.
 */
export const BOOKINGS_PER_PAGE = 100
