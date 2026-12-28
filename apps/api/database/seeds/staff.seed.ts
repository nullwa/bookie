import type { EntityManager } from 'typeorm'

import { STAFF_ROLES, slugify, staffEmail } from '@bookie/kit'

import { SEED_COUNTS, SEED_EMAIL_DOMAIN, fakeUser } from '@/database/seeds/users.seed'
import type { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'

/**
 * Puts each owner on the staff of their businesses, and shares new managers and staff out between them.
 * `manager@bookie.test` and `staff@bookie.test` work for the first business, the known owner's. The others
 * have an address of their business, as if it had created them (`grace.staff1@bookie-test-2.bookie`). The last
 * staff member is deactivated.
 *
 * @param manager The transaction to write through.
 * @param businesses The seeded businesses.
 * @returns Everyone's place in their business, with {@link StaffEntity#user} for all but the owners.
 */
export async function seedStaff(manager: EntityManager, businesses: BusinessEntity[]): Promise<StaffEntity[]> {
  const hired = STAFF_ROLES.flatMap((role) =>
    Array.from({ length: SEED_COUNTS[role] }, (_, index) => {
      const business = businesses[index % businesses.length]!
      const user = fakeUser(manager, role, `${role}@${SEED_EMAIL_DOMAIN}`)
      if (index > 0) user.email = staffEmail(`${slugify(user.firstName) || role}.${role}${index}`, business.slug)
      if (role === 'staff' && index === SEED_COUNTS.staff - 1) user.isActive = false
      return { user, businessId: business.id }
    })
  )
  await manager.save(hired.map(({ user }) => user))

  // The owners first, as when a business is created: the staff list is in this order.
  const owners = await manager.save(businesses.map(({ id, ownerId }) => manager.create(StaffEntity, { businessId: id, userId: ownerId })))
  const others = await manager.save(hired.map(({ user, businessId }) => manager.create(StaffEntity, { businessId, userId: user.id, user })))
  return [...owners, ...others]
}
