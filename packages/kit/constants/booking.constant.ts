/**
 * Where a booking is.
 * - `pending`: made by a client, and the business can still confirm it early or cancel it. The time is taken.
 * - `confirmed`: by the business, or by itself after {@link BOOKING_CONFIRMATION_DELAY}.
 * - `cancelled`: by the client or the business. The time is free again.
 */
export const BOOKING_STATUSES = ['pending', 'confirmed', 'cancelled'] as const

/**
 * How long a booking made by a client waits before it confirms itself, in seconds.
 * One that starts sooner is confirmed when it starts.
 */
export const BOOKING_CONFIRMATION_DELAY = 60 * 60
