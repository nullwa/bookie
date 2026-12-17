import type { ABILITIES, USER_ROLES } from '../constants/user.constant.ts'

/** One of {@link USER_ROLES}, e.g. `'client'`. */
export type UserRole = (typeof USER_ROLES)[number]

/** One of {@link ABILITIES}, e.g. `'staff:view'`. */
export type Ability = (typeof ABILITIES)[number]

/**
 * A user as the API returns it: never the password hash or any token. Dates are ISO 8601 strings.
 *
 * @example
 * {
 *   id: 1,
 *   email: 'ada@example.com',
 *   firstName: 'Ada',
 *   lastName: 'Lovelace',
 *   role: 'client',
 *   abilities: [],
 *   avatarUrl: null,
 *   emailVerifiedAt: null,
 *   createdAt: '2026-12-17T10:00:00.000Z'
 * }
 */
export interface User {
  id?: number
  email: string
  firstName: string
  lastName: string
  role: UserRole
  abilities: Ability[]
  avatarUrl: string | null
  emailVerifiedAt: string | null
  createdAt: string
}
