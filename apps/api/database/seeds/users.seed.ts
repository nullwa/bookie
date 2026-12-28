import { faker } from '@faker-js/faker'
import { Like } from 'typeorm'
import type { DataSource } from 'typeorm'

import type { UserRole } from '@bookie/kit'

import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'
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
 * Each owner gets a business, and the managers and staff are shared out between them: the known
 * accounts (`owner@`, `manager@` and `staff@bookie.test`) work together. Each business has a few services, the
 * first performed by its owner alone and the others by everyone.
 *
 * @param dataSource The connection to seed through.
 * @returns How many accounts were created.
 */
export async function seedUsers(dataSource: DataSource): Promise<number> {
  const repository = dataSource.getRepository(UserEntity)
  // First the staff accounts created since in the seeded businesses, which go with their owners.
  await repository.createQueryBuilder().delete().where('id IN (SELECT s.user_id FROM staff s JOIN businesses b ON b.id = s.business_id JOIN users o ON o.id = b.owner_id WHERE o.email LIKE :seeded)', { seeded: `%@${SEED_EMAIL_DOMAIN}` }).execute()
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
        // A business's own accounts are never left unverified.
        emailVerifiedAt: index === 0 || role === 'manager' || role === 'staff' || faker.datatype.boolean(0.8) ? faker.date.past() : null,
      })
    })
  )
  await repository.save(users)

  const withRole = (wanted: UserRole) => users.filter(({ role }) => role === wanted)
  const businesses = await dataSource.getRepository(BusinessEntity).save(
    withRole('owner').map(({ id }, index) => ({ ownerId: id, name: faker.company.name(), slug: `bookie-test-${index + 1}`, description: faker.company.catchPhrase(), phone: `+216${faker.string.numeric({ length: 8, allowLeadingZeros: false })}`, address: faker.location.streetAddress(), timezone: 'Africa/Tunis' }))
  )
  const members = [withRole('owner'), withRole('manager'), withRole('staff')].flatMap((group) => group.map(({ id }, index) => ({ userId: id, businessId: businesses[index % businesses.length]!.id })))
  const staff = await dataSource.getRepository(StaffEntity).save(members)

  const services = businesses.flatMap(({ id: businessId, ownerId }) => {
    const team = staff.filter((member) => member.businessId === businessId)
    return [
      { businessId, name: 'Consultation', duration: 30, price: 0, staff: team.filter(({ userId }) => userId === ownerId) },
      { businessId, name: 'Haircut', duration: 45, price: 25_000, staff: team },
      { businessId, name: 'Colouring', duration: 120, price: 90_000, staff: team },
    ]
  })
  await dataSource.getRepository(ServiceEntity).save(services)
  return users.length
}
