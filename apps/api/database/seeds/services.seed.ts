import type { EntityManager } from 'typeorm'

import { CURRENCY_DECIMALS } from '@bookie/kit'

import type { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import type { StaffEntity } from '@/modules/staff/entities/staff.entity'

/**
 * The services of every seeded business.
 * `price` is in whole units of its currency (25 TND, 25 EUR). `by` says who performs it: the owner alone,
 * everyone but the owner, or everyone.
 */
export const SEED_SERVICES = [
  { name: 'Consultation', description: 'A first talk about what you need.', duration: 15, price: 0, by: 'owner', isActive: true },
  { name: 'Express session', description: null, duration: 30, price: 25, by: 'team', isActive: true },
  { name: 'Full session', description: 'Everything in the express session, and more time.', duration: 60, price: 45, by: 'everyone', isActive: true },
  { name: 'Premium treatment', description: 'Our longest treatment, products included.', duration: 120, price: 90, by: 'everyone', isActive: true },
  { name: 'Summer offer', description: 'Hidden: clients no longer see it.', duration: 45, price: 30, by: 'team', isActive: false },
] as const satisfies { name: string; description: string | null; duration: number; price: number; by: 'owner' | 'team' | 'everyone'; isActive: boolean }[]

/**
 * Gives each business the services of {@link SEED_SERVICES}, priced in its currency.
 *
 * @param manager The transaction to write through.
 * @param businesses The seeded businesses.
 * @param staff Everyone who works for them, owners included.
 * @returns The services.
 */
export function seedServices(manager: EntityManager, businesses: BusinessEntity[], staff: StaffEntity[]): Promise<ServiceEntity[]> {
  return manager.save(
    businesses.flatMap(({ id: businessId, ownerId, currency }) => {
      const everyone = staff.filter((member) => member.businessId === businessId)
      const performers = { everyone, owner: everyone.filter(({ userId }) => userId === ownerId), team: everyone.filter(({ userId }) => userId !== ownerId) }
      return SEED_SERVICES.map(({ by, price, ...service }) => manager.create(ServiceEntity, { ...service, businessId, price: price * 10 ** CURRENCY_DECIMALS[currency], staff: performers[by] }))
    })
  )
}
