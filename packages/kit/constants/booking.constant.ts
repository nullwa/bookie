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
 * How long before a booking starts nothing should wait anymore, in seconds.
 * One nobody has taken goes to whoever holds its time, and the customer of one that isn't confirmed is told. Also the
 * least notice a business can ask for to move or cancel ({@link BOOKING_RULES}).
 */
export const BOOKING_CHANGE_NOTICE = 2 * 60 * 60

/**
 * How long after booking its customer can still cancel it, however soon it starts, in seconds.
 * For a mistake made once the notice of the business has passed. Only to cancel, not to move.
 */
export const BOOKING_CANCEL_GRACE = 10 * 60

/**
 * The rules each business sets for its clients: the least and the most it can choose, and what it starts with.
 * - `changeNotice`: how long before the start a client can no longer move or cancel, in hours.
 * - `maxDaysAhead`: how far ahead a client can book, in days.
 * - `maxUpcoming`: how many bookings to come a client can have there. Those the business makes for them count.
 *
 * None of them limits the business itself.
 */
export const BOOKING_RULES = {
  changeNotice: { min: BOOKING_CHANGE_NOTICE / 3_600, max: 7 * 24, default: 2 },
  maxDaysAhead: { min: 1, max: 365, default: 90 },
  maxUpcoming: { min: 1, max: 20, default: 5 },
} as const

/**
 * How long before a booking starts its customer is reminded of it, in seconds.
 */
export const BOOKING_REMINDER_NOTICE = 24 * 60 * 60

/**
 * Who can cancel a booking: its customer, or anyone of the business.
 */
export const BOOKING_PARTIES = ['customer', 'business'] as const

/**
 * How many bookings `GET /bookings` gives per page.
 */
export const BOOKINGS_PER_PAGE = 100
