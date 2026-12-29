/**
 * A kind of resource, from the list every business chooses from.
 * `isApproved` is `false` while one an owner suggested waits for an admin: it can't be used yet. Dates are ISO 8601 strings.
 *
 * @example { id: 3, name: 'Court', isApproved: true, createdAt: '2026-12-29T10:00:00.000Z', updatedAt: '2026-12-29T10:00:00.000Z' }
 */
export interface ResourceType {
  id: number
  name: string
  isApproved: boolean
  createdAt: string
  updatedAt: string
}

/**
 * Something of a business customers can book, with someone's time or instead of it, as the API returns it: a table, a room...
 * `type` is one of the platform's list ({@link ResourceType}). `capacity` is how many people it's for. Dates
 * are ISO 8601 strings.
 *
 * @example { id: 2, businessId: 1, type: { id: 3, name: 'Court' }, name: 'Court 2', capacity: 4, createdAt: '2026-12-29T10:00:00.000Z', updatedAt: '2026-12-29T10:00:00.000Z' }
 */
export interface Resource {
  id: number
  businessId: number
  type: { id: number; name: string }
  name: string
  capacity: number
  createdAt: string
  updatedAt: string
}
