import type { Currency } from './currency.type.ts'

/**
 * Something clients can book at a business, as the API returns it.
 * `duration` is in minutes. `price` is in the smallest unit of `currency`, the business's: `25000` millimes
 * is 25 TND, `2500` cents is 25 EUR (`CURRENCY_DECIMALS`). `staffIds` are the people who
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
  name: string
  description: string | null
  duration: number
  price: number
  currency: Currency
  isActive: boolean
  staffIds: number[]
  createdAt: string
  updatedAt: string
}
