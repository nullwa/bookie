import { faker } from '@faker-js/faker'
import type { EntityManager } from 'typeorm'

import type { Currency } from '@bookie/kit'

import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import type { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * The seeded businesses, one in each currency at least, the last one a restaurant.
 * `owner` is the position of the owner in the seeded ones: the second is on the enterprise plan, so has several.
 */
export const SEED_BUSINESSES = [
  { owner: 0, name: 'Salon Yasmine', description: 'Hair and beauty, by appointment.', timezone: 'Africa/Tunis', currency: 'TND' },
  { owner: 1, name: 'Barbier du Lac', description: 'Cuts and shaves for men.', timezone: 'Africa/Tunis', currency: 'TND' },
  { owner: 1, name: 'Spa Lumière', description: 'Massages and facials in the heart of Paris.', timezone: 'Europe/Paris', currency: 'EUR' },
  { owner: 2, name: 'Studio North', description: null, timezone: 'America/New_York', currency: 'USD' },
  { owner: 1, name: 'Restaurant Le Phare', description: 'Fish and seafood by the harbour.', timezone: 'Africa/Tunis', currency: 'TND' },
] as const satisfies { owner: number; name: string; description: string | null; timezone: string; currency: Currency }[]

/**
 * Creates the businesses of {@link SEED_BUSINESSES}.
 * Their slugs (`bookie-test-1`, `bookie-test-2`…) leave the ones made from their names free.
 *
 * @param manager The transaction to write through.
 * @param owners The seeded owners.
 * @returns The businesses, in order: the first is the known owner's.
 */
export function seedBusinesses(manager: EntityManager, owners: UserEntity[]): Promise<BusinessEntity[]> {
  return manager.save(
    SEED_BUSINESSES.map(({ owner, ...business }, index) =>
      manager.create(BusinessEntity, {
        ...business,
        ownerId: owners[owner]!.id,
        slug: `bookie-test-${index + 1}`,
        phone: `+216${faker.string.numeric({ length: 8, allowLeadingZeros: false })}`,
        address: faker.location.streetAddress(),
      })
    )
  )
}
