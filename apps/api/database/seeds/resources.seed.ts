import { In } from 'typeorm'
import type { EntityManager } from 'typeorm'

import type { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ResourceTypeEntity } from '@/modules/resources/entities/resource-type.entity'
import { ResourceEntity } from '@/modules/resources/entities/resource.entity'

/**
 * The types of resources, as an admin would list them. The first is the seeded restaurant's.
 */
export const SEED_RESOURCE_TYPES = ['Table', 'Room', 'Court']

/**
 * How many people each table of the seeded restaurant is for.
 */
export const SEED_TABLES = [2, 2, 4, 4, 6]

/**
 * Lists the types of {@link SEED_RESOURCE_TYPES}, and gives the restaurant the tables of {@link SEED_TABLES}.
 * Types belong to no business: those already there are kept, with any other an admin added.
 *
 * @param manager The transaction to write through.
 * @param businesses The seeded businesses, the restaurant last.
 * @returns The type of the restaurant's tables.
 */
export async function seedResources(manager: EntityManager, businesses: BusinessEntity[]): Promise<ResourceTypeEntity> {
  const existing = await manager.findBy(ResourceTypeEntity, { name: In(SEED_RESOURCE_TYPES) })
  // An owner may have suggested one of them.
  await manager.update(ResourceTypeEntity, { name: In(SEED_RESOURCE_TYPES) }, { isApproved: true })
  const missing = SEED_RESOURCE_TYPES.filter((name) => !existing.some((type) => type.name === name))
  const types = [...existing, ...(await manager.save(missing.map((name) => manager.create(ResourceTypeEntity, { name, isApproved: true }))))]
  const type = types.find(({ name }) => name === SEED_RESOURCE_TYPES[0])!
  await manager.save(SEED_TABLES.map((capacity, index) => manager.create(ResourceEntity, { businessId: businesses.at(-1)!.id, typeId: type.id, name: `Table ${index + 1}`, capacity })))
  return type
}
