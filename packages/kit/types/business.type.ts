import type { OpeningRange } from './availability.type.ts'
import type { Currency } from './currency.type.ts'
import type { Service } from './service.type.ts'
import type { Staff } from './staff.type.ts'

/**
 * A business as the API returns it.
 * `slug` is its unique short name, made from its first name and never changed: its staff's addresses end
 * with it. The prices of its services are in `currency`. Dates are ISO 8601
 * strings.
 *
 * @example
 * {
 *   id: 1,
 *   ownerId: 7,
 *   name: 'Salon Yasmine',
 *   slug: 'salon-yasmine',
 *   description: 'Hair and beauty, by appointment.',
 *   phone: '+21671123456',
 *   address: '12 avenue Habib Bourguiba, Tunis',
 *   logoUrl: null,
 *   timezone: 'Africa/Tunis',
 *   currency: 'TND',
 *   createdAt: '2026-12-26T10:00:00.000Z',
 *   updatedAt: '2026-12-26T10:00:00.000Z'
 * }
 */
export interface Business {
  id: number
  ownerId: number
  name: string
  slug: string
  description: string | null
  phone: string | null
  address: string | null

  /**
   * Address of the logo, or `null` for none.
   */
  logoUrl: string | null
  timezone: string
  currency: Currency
  createdAt: string
  updatedAt: string
}

/**
 * A photo of a business.
 *
 * @example { id: 4, url: 'http://localhost:4000/uploads/0b8f6c1e-2f0a-4b57-9a35-6f0d4c0d3f11.jpg' }
 */
export interface BusinessPhoto {
  /**
   * The photo's id.
   */
  id: number

  /**
   * The address of the picture, for anyone.
   */
  url: string
}

/**
 * A business with its photos, in the order the owner chose, and the people who work for it, in the order they were added:
 * its owner first.
 */
export interface BusinessWithStaff extends Business {
  /**
   * Its photos, in the order the owner chose.
   */
  photos: BusinessPhoto[]
  staff: Staff[]
}

/**
 * A business as anyone can see it, signed in or not.
 * Nothing about its owner's account. `slug` is its address: `GET /businesses/:slug`.
 */
export type BusinessSummary = Pick<Business, 'id' | 'name' | 'slug' | 'description' | 'phone' | 'address' | 'logoUrl' | 'timezone' | 'currency'>

/**
 * One page of the businesses found.
 * `total` counts those of every page, `perPage` is how many a page has at most.
 */
export interface BusinessPage {
  businesses: BusinessSummary[]
  page: number
  perPage: number
  total: number
}

/**
 * A service as anyone can see it, with the people a customer can choose (`id` in the staff list).
 * `staff` is empty for one that only takes a resource (`needsStaff` is `false`), or while nobody can perform it.
 */
export interface PublicService extends Pick<Service, 'id' | 'name' | 'description' | 'duration' | 'price' | 'currency' | 'resourceType' | 'needsStaff'> {
  staff: Pick<Staff, 'id' | 'firstName' | 'lastName' | 'avatarUrl'>[]
}

/**
 * The page of a business, all a customer needs before choosing a time.
 * Its photos, its week, from Monday, in its `timezone`, and the services they can book, by name.
 */
export interface BusinessProfile extends BusinessSummary {
  /**
   * Its photos, in the order the owner chose.
   */
  photos: BusinessPhoto[]
  hours: OpeningRange[]
  services: PublicService[]
}

/**
 * Someone who booked at a business, with or without an account, as its people see them.
 * `bookings` counts theirs in this business, past and to come, but not the cancelled ones; `noShows` those they didn't
 * come to. `lastVisitAt` is when the last one they came to started, or `null`, in UTC.
 *
 * @example { id: 9, firstName: 'Ada', lastName: 'Lovelace', phone: '+21620123456', bookings: 6, noShows: 1, lastVisitAt: '2026-12-20T13:00:00.000Z' }
 */
export interface BusinessCustomer {
  /**
   * The customer's id, for `GET /bookings?businessId=&customerId=`.
   */
  id: number

  /**
   * Their first name.
   */
  firstName: string

  /**
   * Their last name.
   */
  lastName: string

  /**
   * Their phone number, or `null` if they gave none.
   */
  phone: string | null

  /**
   * How many bookings they have in this business, past and to come, without the cancelled ones.
   */
  bookings: number

  /**
   * How many of these they didn't come to.
   */
  noShows: number

  /**
   * When the last one they came to started, in UTC, or `null` if there is none.
   */
  lastVisitAt: string | null
}

/**
 * One page of the customers of a business, by name.
 * `total` counts those of every page, `perPage` is how many a page has at most.
 */
export interface BusinessCustomerPage {
  /**
   * The customers of this page, by name.
   */
  customers: BusinessCustomer[]

  /**
   * The number of this page, from `1`.
   */
  page: number

  /**
   * How many a page has at most.
   */
  perPage: number

  /**
   * How many customers there are on every page together.
   */
  total: number
}
