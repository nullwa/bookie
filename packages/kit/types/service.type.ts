/**
 * Something clients can book at a business, as the API returns it.
 * `duration` is in minutes and `price` in millimes (`25000` is 25 TND). `staffIds` are the people who
 * perform it, by their place in the business (`Staff.id`), the owner included. `isActive` is `false` while
 * it's hidden from clients. Dates are ISO 8601 strings.
 *
 * @example
 * {
 *   id: 4,
 *   businessId: 1,
 *   name: 'Haircut',
 *   description: 'Wash, cut and blow-dry.',
 *   duration: 45,
 *   price: 25000,
 *   isActive: true,
 *   staffIds: [1, 3],
 *   createdAt: '2026-12-28T10:00:00.000Z',
 *   updatedAt: '2026-12-28T10:00:00.000Z'
 * }
 */
export interface Service {
  id: number
  businessId: number
  name: string
  description: string | null
  duration: number
  price: number
  isActive: boolean
  staffIds: number[]
  createdAt: string
  updatedAt: string
}
