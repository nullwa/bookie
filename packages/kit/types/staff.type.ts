import type { BUSINESS_ROLES, STAFF_ROLES } from '../constants/user.constant.ts'
import type { Booking } from './booking.type.ts'
import type { Business } from './business.type.ts'

/**
 * One of {@link STAFF_ROLES}: the role of someone who works for a business they don't own.
 */
export type StaffRole = (typeof STAFF_ROLES)[number]

/**
 * One of {@link BUSINESS_ROLES}: the role of anyone in a business's staff list, its owner included.
 */
export type BusinessRole = (typeof BUSINESS_ROLES)[number]

/**
 * Someone who works for a business, its owner included, as the API returns them.
 * `id` is their place in this business, `userId` their account. `isActive` is `false` once deactivated.
 * Dates are ISO 8601 strings.
 *
 * @example
 * {
 *   id: 3,
 *   userId: 12,
 *   businessId: 1,
 *   email: 'grace@salon-yasmine.bookie',
 *   firstName: 'Grace',
 *   lastName: 'Hopper',
 *   avatarUrl: null,
 *   role: 'staff',
 *   isActive: true,
 *   joinedAt: '2026-12-28T10:00:00.000Z'
 * }
 */
export interface Staff {
  id: number
  userId: number
  businessId: number
  email: string
  firstName: string
  lastName: string
  avatarUrl: string | null
  role: BusinessRole
  isActive: boolean
  joinedAt: string
}

/**
 * Someone just deactivated, with the bookings to come they still have.
 * They stay until the business gives them to someone else, moves or cancels them.
 */
export interface StaffWithBookings extends Staff {
  bookings: Booking[]
}

/**
 * Where the signed-in manager or staff member works: their place there, and the business.
 */
export interface Workplace {
  staff: Staff
  business: Business
}
