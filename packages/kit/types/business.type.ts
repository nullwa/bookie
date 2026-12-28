/**
 * A business as the API returns it.
 * `slug` is its unique short name, made from its first name and never changed: its staff's addresses end
 * with it. Dates are ISO 8601 strings.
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
  createdAt: string
  updatedAt: string
}
