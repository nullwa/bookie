import type { Ability, UserRole } from '../types/user.type.ts'

/**
 * Every role a user can have.
 * - `admin`: the platform administrator; holds every ability.
 * - `owner`, `manager`, `staff`: people working for a business, from most to least rights.
 * - `client`: someone who books with businesses.
 */
export const USER_ROLES = ['admin', 'owner', 'manager', 'staff', 'client'] as const

/**
 * Roles anyone can pick when registering.
 * Managers and staff get their account from their business; admins are never self-registered.
 */
export const REGISTRABLE_ROLES = ['client', 'owner'] as const satisfies readonly UserRole[]

/**
 * Roles of the people who work for a business they don't own.
 * The business creates their account with one, and the account lasts as long as they work there.
 */
export const STAFF_ROLES = ['manager', 'staff'] as const satisfies readonly UserRole[]

/**
 * Roles of everyone who can perform a business's services: its owner, and {@link STAFF_ROLES}.
 */
export const BUSINESS_ROLES = ['owner', ...STAFF_ROLES] as const satisfies readonly UserRole[]

/**
 * How the address of every staff account ends, after the business's slug: `grace@salon-yasmine.bookie`.
 * Not a real domain: nothing is ever sent there, and nobody can register with it.
 */
export const STAFF_EMAIL_DOMAIN = 'bookie'

/**
 * The name past bookings show for a customer or an owner who deleted their account.
 */
export const DELETED_USER_NAME = { firstName: 'Deleted', lastName: 'account' } as const

/**
 * Fine-grained permissions, named `resource:action`.
 */
export const ABILITIES = ['user:view', 'user:mod', 'user:delete', 'staff:view', 'staff:mod', 'staff:delete', 'service:view', 'service:mod', 'service:delete'] as const

/**
 * Abilities a user receives with their role: when the account is created, and when their
 * business changes their role.
 */
export const ROLE_ABILITIES = {
  admin: ABILITIES,
  owner: ['staff:view', 'staff:mod', 'staff:delete', 'service:view', 'service:mod', 'service:delete'],
  manager: ['staff:view', 'staff:mod', 'service:view', 'service:mod'],
  staff: ['staff:view', 'service:view'],
  client: [],
} as const satisfies Record<UserRole, readonly Ability[]>

/**
 * How many accounts `GET /users` gives per page.
 */
export const USERS_PER_PAGE = 20
