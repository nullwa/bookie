import type { Booking } from './booking.type.ts'
import type { Currency } from './currency.type.ts'

/**
 * Something clients can book at a business, as the API returns it.
 * `duration` is in minutes. `price` is in the smallest unit of `currency`, the business's: `25000` millimes
 * is 25 TND, `2500` cents is 25 EUR (`CURRENCY_DECIMALS`). `staffIds` are the people who
 * perform it, by their place in the business (`Staff.id`), the owner included. With
 * a `resourceType`, a booking takes one of the business's resources of that type. `needsStaff` is `true` when it takes the
 * time of someone who performs it, with or without a resource; `false` when it only takes a resource, and nobody
 * performs it. `isActive` is `false` while it's hidden from clients. Dates are ISO 8601 strings.
 *
 * @example
 * {
 *   id: 4,
 *   businessId: 1,
 *   resourceType: null,
 *   needsStaff: true,
 *   name: 'Haircut',
 *   description: 'Wash, cut and blow-dry.',
 *   duration: 45,
 *   breakAfter: 0,
 *   price: 25000,
 *   currency: 'TND',
 *   isActive: true,
 *   staffIds: [1, 3],
 *   createdAt: '2026-12-28T10:00:00.000Z',
 *   updatedAt: '2026-12-28T10:00:00.000Z'
 * }
 */
export interface Service {
  id: number
  businessId: number
  resourceType: { id: number; name: string } | null
  needsStaff: boolean
  name: string
  description: string | null
  duration: number

  /**
   * How long the person and the resource stay busy afterwards, in minutes, e.g. to clean; `0` for no break.
   * Only the business sees it.
   */
  breakAfter: number
  price: number
  currency: Currency
  isActive: boolean
  staffIds: number[]
  createdAt: string
  updatedAt: string
}

/**
 * A service just changed, with its bookings to come whose person doesn't perform it anymore.
 * They stay with them until the business gives them to someone else, moves or cancels them.
 */
export interface ServiceWithBookings extends Service {
  bookings: Booking[]
}
