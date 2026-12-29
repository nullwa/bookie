import type { EntityManager } from 'typeorm'

import { CURRENCY_DECIMALS } from '@bookie/kit'

import type { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import type { ResourceTypeEntity } from '@/modules/resources/entities/resource-type.entity'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import type { StaffEntity } from '@/modules/staff/entities/staff.entity'

/**
 * The services of every seeded business but the restaurant.
 * `price` is in whole units of its currency (25 TND, 25 EUR). `by` says who performs it: the owner alone,
 * everyone but the owner, or everyone.
 */
export const SEED_SERVICES = [
  { name: 'Consultation', description: 'A first talk about what you need.', duration: 15, price: 0, by: 'owner', isActive: true },
  { name: 'Express session', description: null, duration: 30, price: 25, by: 'team', isActive: true },
  { name: 'Full session', description: 'Everything in the express session, and more time.', duration: 60, price: 45, by: 'everyone', isActive: true },
  { name: 'Premium treatment', description: 'Our longest treatment, products included.', duration: 120, breakAfter: 15, price: 90, by: 'everyone', isActive: true },
  { name: 'Summer offer', description: 'Hidden: clients no longer see it.', duration: 45, price: 30, by: 'team', isActive: false },
] as const satisfies { name: string; description: string | null; duration: number; breakAfter?: number; price: number; by: 'owner' | 'team' | 'everyone'; isActive: boolean }[]

/**
 * Gives each business the services of {@link SEED_SERVICES}, priced in its currency. The last one, the
 * restaurant, only has one to book its tables. The spa also has a massage, which takes someone and a room.
 *
 * @param manager The transaction to write through.
 * @param businesses The seeded businesses.
 * @param staff Everyone who works for them, owners included.
 * @param spa The business that is a spa.
 * @param types The types of the restaurant's tables and of the spa's rooms.
 * @returns The services.
 */
export function seedServices(manager: EntityManager, businesses: BusinessEntity[], staff: StaffEntity[], spa: BusinessEntity, types: { table: ResourceTypeEntity; room: ResourceTypeEntity }): Promise<ServiceEntity[]> {
  const restaurant = businesses.at(-1)!
  const dinner = manager.create(ServiceEntity, { businessId: restaurant.id, resourceTypeId: types.table.id, name: 'Table', description: 'For lunch or dinner.', duration: 90, price: 0, staff: [] })
  const masseurs = staff.filter(({ businessId, userId }) => businessId === spa.id && userId !== spa.ownerId)
  const massage = manager.create(ServiceEntity, { businessId: spa.id, resourceTypeId: types.room.id, needsBoth: true, name: 'Massage', description: 'In a room of your own.', duration: 60, price: 80 * 10 ** CURRENCY_DECIMALS[spa.currency], staff: masseurs })

  return manager.save([
    ...businesses.slice(0, -1).flatMap(({ id: businessId, ownerId, currency }) => {
      const everyone = staff.filter((member) => member.businessId === businessId)
      const performers = { everyone, owner: everyone.filter(({ userId }) => userId === ownerId), team: everyone.filter(({ userId }) => userId !== ownerId) }
      return SEED_SERVICES.map(({ by, price, ...service }) => manager.create(ServiceEntity, { ...service, businessId, price: price * 10 ** CURRENCY_DECIMALS[currency], staff: performers[by] }))
    }),
    dinner,
    massage,
  ])
}
