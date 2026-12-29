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
  timezone: string
  currency: Currency
  createdAt: string
  updatedAt: string
}

/**
 * A business with the people who work for it, in the order they were added: its owner first.
 */
export interface BusinessWithStaff extends Business {
  staff: Staff[]
}

/**
 * A business as anyone can see it, signed in or not.
 * Nothing about its owner's account. `slug` is its address: `GET /businesses/:slug`.
 */
export type BusinessSummary = Pick<Business, 'id' | 'name' | 'slug' | 'description' | 'phone' | 'address' | 'timezone' | 'currency'>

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
 * Its week, from Monday, in its `timezone`, and the services they can book, by name.
 */
export interface BusinessProfile extends BusinessSummary {
  hours: OpeningRange[]
  services: PublicService[]
}
