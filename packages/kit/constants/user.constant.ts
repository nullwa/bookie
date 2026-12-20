import type { Ability, UserRole } from '../types/user.type.ts'

/**
 * Every role a user can have.
 *
 * - `admin`: the platform administrator; holds every ability.
 * - `owner`, `manager`, `staff`: people working for a business, from most to least rights.
 * - `client`: someone who books with businesses.
 */
export const USER_ROLES = ['admin', 'owner', 'manager', 'staff', 'client'] as const

/**
 * Roles anyone can pick when registering.
 *
 * Managers and staff join through their business; admins are never self-registered.
 */
export const REGISTRABLE_ROLES = ['client', 'owner'] as const satisfies readonly UserRole[]

/**
 * Fine-grained permissions, named `resource:action`.
 */
export const ABILITIES = ['user:view', 'user:mod', 'user:delete', 'staff:view', 'staff:mod', 'staff:delete'] as const

/**
 * Abilities a user receives with their role when the account is created.
 *
 * A later role change doesn't update them.
 */
export const ROLE_ABILITIES = {
  admin: ABILITIES,
  owner: ['staff:view', 'staff:mod', 'staff:delete'],
  manager: ['staff:view', 'staff:mod'],
  staff: ['staff:view'],
  client: [],
} as const satisfies Record<UserRole, readonly Ability[]>
