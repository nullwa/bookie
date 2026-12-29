import type { ABILITIES, REGISTRABLE_ROLES, USER_ROLES } from '../constants/user.constant.ts'
import type { Business } from './business.type.ts'
import type { Plan } from './plan.type.ts'

/**
 * One of {@link USER_ROLES}, e.g. `'client'`.
 */
export type UserRole = (typeof USER_ROLES)[number]

/**
 * One of {@link REGISTRABLE_ROLES}: a role anyone can pick when they sign up.
 */
export type RegistrableRole = (typeof REGISTRABLE_ROLES)[number]

/**
 * One of {@link ABILITIES}, e.g. `'staff:view'`.
 */
export type Ability = (typeof ABILITIES)[number]

/**
 * A user as the API returns it: every column but the password (which the API never loads) and
 * internal bookkeeping.
 * Dates are ISO 8601 strings.
 *
 * @example
 * {
 *   id: 1,
 *   email: 'ada@example.com',
 *   firstName: 'Ada',
 *   lastName: 'Lovelace',
 *   phone: '+21620123456',
 *   role: 'client',
 *   abilities: [],
 *   plan: 'standard',
 *   avatarUrl: null,
 *   googleId: null,
 *   emailVerifiedAt: null,
 *   isActive: true,
 *   createdAt: '2026-12-17T10:00:00.000Z',
 *   updatedAt: '2026-12-17T10:00:00.000Z'
 * }
 */
export interface User {
  id: number
  email: string
  firstName: string
  lastName: string
  phone: string | null
  role: UserRole
  abilities: Ability[]
  plan: Plan
  avatarUrl: string | null
  googleId: string | null
  emailVerifiedAt: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

/**
 * An account as an administrator sees it in the list, with the businesses they own or work for.
 */
export interface UserWithBusinesses extends User {
  /**
   * The businesses they own or work for, the first joined first. Empty for a client or an admin.
   */
  businesses: Pick<Business, 'id' | 'name' | 'slug'>[]
}

/**
 * One page of accounts, the newest first.
 * `total` counts those of every page, `perPage` is how many a page has at most.
 */
export interface UserPage {
  /**
   * The accounts of this page, the newest first.
   */
  users: UserWithBusinesses[]

  /**
   * The number of this page, from `1`.
   */
  page: number

  /**
   * How many a page has at most.
   */
  perPage: number

  /**
   * How many accounts there are on every page together.
   */
  total: number
}
