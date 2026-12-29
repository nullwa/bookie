import { faker } from '@faker-js/faker'
import type { EntityManager } from 'typeorm'

import type { UserRole } from '@bookie/kit'

import { UserEntity } from '@/modules/users/entities/user.entity'

//#region Constants

/**
 * Every seeded account's email ends with it, except those businesses name after themselves.
 * Re-seeding replaces only the seeded accounts. `.test` is reserved: no real inbox.
 */
export const SEED_EMAIL_DOMAIN = 'bookie.test'

/**
 * The password of every seeded account.
 */
export const SEED_PASSWORD = 'password123'

/**
 * How many accounts of each role.
 * The first of each has a known email, always verified so it can sign in: `<role>@bookie.test` (e.g.
 * `owner@bookie.test`).
 */
export const SEED_COUNTS = { admin: 1, owner: 3, manager: 5, staff: 10, client: 20 } as const satisfies Record<UserRole, number>

/**
 * The second owner, on the enterprise plan, with several businesses.
 */
export const SEED_ENTERPRISE_EMAIL = `enterprise@${SEED_EMAIL_DOMAIN}`

/**
 * The accounts to sign in with: one of each role, and the owner on the enterprise plan.
 */
export const SEED_ACCOUNTS = [...Object.keys(SEED_COUNTS).map((role) => `${role}@${SEED_EMAIL_DOMAIN}`), SEED_ENTERPRISE_EMAIL]

//#endregion

//#region Seeders

/**
 * Creates the accounts that don't belong to a business: the admin, the owners and the clients.
 * The known ones ({@link SEED_ACCOUNTS}) can always sign in. Of the other clients, some never verified
 * their email, and the last one is deactivated.
 *
 * @param manager The transaction to write through.
 * @returns The accounts, by role.
 */
export async function seedUsers(manager: EntityManager): Promise<Record<'admin' | 'owner' | 'client', UserEntity[]>> {
  const create = (role: 'admin' | 'owner' | 'client') =>
    Array.from({ length: SEED_COUNTS[role] }, (_, index) => {
      const user = fakeUser(manager, role, index === 0 ? `${role}@${SEED_EMAIL_DOMAIN}` : undefined)
      if (role === 'owner' && index === 1) Object.assign(user, { email: SEED_ENTERPRISE_EMAIL, plan: 'enterprise' })
      // They need one to book.
      if (role === 'client') user.phone = `+216900000${String(index).padStart(2, '0')}`
      if (role === 'client' && index > 0 && faker.datatype.boolean(0.2)) user.emailVerifiedAt = null
      if (role === 'client' && index === SEED_COUNTS.client - 1) user.isActive = false
      return user
    })

  const users = { admin: create('admin'), owner: create('owner'), client: create('client') }
  await manager.save(Object.values(users).flat())
  return users
}

//#endregion

//#region Helpers

/**
 * A fake account, verified, not saved yet.
 * The entity hashes the password and gives the role's abilities once saved, as for a real sign-up.
 *
 * @param manager The transaction it will be saved through.
 * @param role Its role.
 * @param email Its address; a random one under {@link SEED_EMAIL_DOMAIN} unless given.
 * @returns The account.
 */
export function fakeUser(manager: EntityManager, role: UserRole, email?: string): UserEntity {
  const firstName = faker.person.firstName()
  const lastName = faker.person.lastName()
  return manager.create(UserEntity, {
    email: email ?? `${role}.${faker.string.alphanumeric({ length: 10, casing: 'lower' })}@${SEED_EMAIL_DOMAIN}`,
    password: SEED_PASSWORD,
    firstName,
    lastName,
    role,
    avatarUrl: faker.image.avatar(),
    emailVerifiedAt: faker.date.past(),
  })
}

//#endregion
