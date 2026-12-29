import { In } from 'typeorm'
import type { EntityManager } from 'typeorm'

import type { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ResourceTypeEntity } from '@/modules/resources/entities/resource-type.entity'
import { ResourceEntity } from '@/modules/resources/entities/resource.entity'

/**
 * The types of resources, as an admin would list them. The first is the seeded restaurant's, the second the spa's.
 */
export const SEED_RESOURCE_TYPES = ['Table', 'Room', 'Court']

/**
 * How many people each table of the seeded restaurant is for.
 */
export const SEED_TABLES = [2, 2, 4, 4, 6]

/**
 * How many massage rooms the seeded spa has.
 */
export const SEED_ROOMS = 2

/**
 * Lists the types of {@link SEED_RESOURCE_TYPES}, gives the restaurant the tables of {@link SEED_TABLES}, and the spa its
 * {@link SEED_ROOMS}.
 * Types belong to no business: those already there are kept, with any other an admin added.
 *
 * @param manager The transaction to write through.
 * @param businesses The seeded businesses, the restaurant last.
 * @param spa The one that is a spa.
 * @returns The types of the restaurant's tables and of the spa's rooms.
 */
export async function seedResources(manager: EntityManager, businesses: BusinessEntity[], spa: BusinessEntity): Promise<{ table: ResourceTypeEntity; room: ResourceTypeEntity }> {
  const existing = await manager.findBy(ResourceTypeEntity, { name: In(SEED_RESOURCE_TYPES) })
  // An owner may have suggested one of them.
  await manager.update(ResourceTypeEntity, { name: In(SEED_RESOURCE_TYPES) }, { isApproved: true })
  const missing = SEED_RESOURCE_TYPES.filter((name) => !existing.some((type) => type.name === name))
  const types = [...existing, ...(await manager.save(missing.map((name) => manager.create(ResourceTypeEntity, { name, isApproved: true }))))]
  const [table, room] = SEED_RESOURCE_TYPES.map((name) => types.find((type) => type.name === name)!) as [ResourceTypeEntity, ResourceTypeEntity]
  await manager.save([
    ...SEED_TABLES.map((capacity, index) => manager.create(ResourceEntity, { businessId: businesses.at(-1)!.id, typeId: table.id, name: `Table ${index + 1}`, capacity })),
    ...Array.from({ length: SEED_ROOMS }, (_, index) => manager.create(ResourceEntity, { businessId: spa.id, typeId: room.id, name: `Room ${index + 1}`, capacity: 1 })),
  ])
  return { table, room }
}
