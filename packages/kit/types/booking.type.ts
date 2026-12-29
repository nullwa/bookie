import type { BOOKING_PARTIES, BOOKING_STATUSES } from '../constants/booking.constant.ts'
import type { Currency } from './currency.type.ts'

/**
 * One of {@link BOOKING_STATUSES}, e.g. `'pending'`.
 */
export type BookingStatus = (typeof BOOKING_STATUSES)[number]

/**
 * One of {@link BOOKING_PARTIES}, e.g. `'customer'`.
 */
export type BookingParty = (typeof BOOKING_PARTIES)[number]

/**
 * A booking: who gets what, from whom or with which resource, and when.
 * The same for the customer and for the business. `confirmedAt` is when the business
 * confirmed it, or `null` while it hasn't. `staff` is `null` until someone takes it, or is given it.
 *
 * When it takes a resource, `resource` and `guests` say which one, of what `type`, and for how many people; both are
 * `null` otherwise. `staff` stays `null` if nobody performs the service. Dates are ISO 8601 strings, in UTC; show them in
 * `business.timezone`.
 *
 * `price` is what the service cost when it was booked, in the smallest unit of `currency`. What was deleted since still
 * shows its name; a customer who deleted their account shows `DELETED_USER_NAME`. `isOutsideHours` is `true` when the
 * business chose a time it is closed, `false` otherwise.
 *
 * @example
 * {
 *   id: 1,
 *   status: 'pending',
 *   startsAt: '2027-01-04T13:00:00.000Z',
 *   endsAt: '2027-01-04T14:00:00.000Z',
 *   confirmedAt: null,
 *   business: { id: 1, name: 'Salon Yasmine', phone: '+21671123456', address: '12 avenue Habib Bourguiba, Tunis', timezone: 'Africa/Tunis' },
 *   service: { id: 12, name: 'Haircut' },
 *   staff: { id: 3, firstName: 'Grace', lastName: 'Hopper' },
 *   resource: null,
 *   guests: null,
 *   price: 25000,
 *   currency: 'TND',
 *   isOutsideHours: false,
 *   note: 'Allergic to ammonia.',
 *   changeNotice: 2,
 *   cancelledBy: null,
 *   cancelReason: null,
 *   customer: { id: 9, firstName: 'Ada', lastName: 'Lovelace', phone: '+21620123456' },
 *   createdAt: '2027-01-02T10:00:00.000Z'
 * }
 */
export interface Booking {
  id: number
  status: BookingStatus
  startsAt: string
  endsAt: string
  confirmedAt: string | null

  /**
   * The business it is at, with how to reach it.
   */
  business: { id: number; name: string; phone: string | null; address: string | null; timezone: string }
  service: { id: number; name: string }
  staff: { id: number; firstName: string; lastName: string } | null
  resource: { id: number; name: string; type: string } | null
  guests: number | null
  price: number
  currency: Currency
  isOutsideHours: boolean

  /**
   * What the customer, or the business booking for them, wrote when booking, or `null`.
   */
  note: string | null

  /**
   * How long before the start its customer can no longer move or cancel it, in hours: the business's when it was booked.
   */
  changeNotice: number

  /**
   * Who cancelled it, or `null` if it isn't cancelled, or was before this was kept.
   */
  cancelledBy: BookingParty | null

  /**
   * Why it was cancelled, if they said.
   */
  cancelReason: string | null
  customer: { id: number; firstName: string; lastName: string; phone: string | null }
  createdAt: string
}

/**
 * One page of bookings.
 * `total` counts those of every page, `perPage` is how many a page has at most.
 */
export interface BookingPage {
  /**
   * The bookings of this page, in the order asked for.
   */
  bookings: Booking[]

  /**
   * The number of this page, from `1`.
   */
  page: number

  /**
   * How many a page has at most.
   */
  perPage: number

  /**
   * How many bookings there are on every page together.
   */
  total: number
}
