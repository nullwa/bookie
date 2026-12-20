import { faker } from '@faker-js/faker'
import { Like } from 'typeorm'
import type { DataSource } from 'typeorm'

import type { UserRole } from '@bookie/kit'

import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * Every seeded account's email ends with it, so re-seeding replaces only those.
 * `.test` is reserved: no real inbox.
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
export const SEED_COUNTS = { admin: 1, owner: 3, manager: 3, staff: 6, client: 20 } as const satisfies Record<UserRole, number>

/**
 * Replaces the seeded accounts with fresh fake ones (Faker): names, avatars, most emails verified.
 * The known accounts (`<role>@bookie.test`) are always verified.
 * Accounts outside {@link SEED_EMAIL_DOMAIN} are left alone. The entity hashes the password and gives
 * each role its abilities, as for a real sign-up.
 *
 * @param dataSource The connection to seed through.
 * @returns How many accounts were created.
 */
export async function seedUsers(dataSource: DataSource): Promise<number> {
  const repository = dataSource.getRepository(UserEntity)
  await repository.delete({ email: Like(`%@${SEED_EMAIL_DOMAIN}`) })

  const users = Object.entries(SEED_COUNTS).flatMap(([role, count]) =>
    Array.from({ length: count }, (_, index) => {
      const firstName = faker.person.firstName()
      const lastName = faker.person.lastName()
      const local = index === 0 ? role : `${faker.internet.username({ firstName, lastName })}.${role}${index}`
      return repository.create({
        email: `${local}@${SEED_EMAIL_DOMAIN}`.toLowerCase(),
        password: SEED_PASSWORD,
        firstName,
        lastName,
        role: role as UserRole,
        avatarUrl: faker.image.avatar(),
        emailVerifiedAt: index === 0 || faker.datatype.boolean(0.8) ? faker.date.past() : null,
      })
    })
  )
  await repository.save(users)
  return users.length
}
