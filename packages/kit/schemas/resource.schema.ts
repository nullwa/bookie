import { z } from 'zod'

import type { Resource, ResourceType } from '../types/resource.type.ts'
import { idParamsSchema } from './api.schema.ts'

//#region Types of resources

/**
 * Body of `POST /resources/types`: a type to add to the list every business chooses from, or to suggest.
 * Its name is unique. Unknown fields are rejected.
 *
 * @example { name: 'Court' }
 */
export const createResourceTypeSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
})

/**
 * Body of `PATCH /resources/types/:id`: the new name. Unknown fields are rejected.
 *
 * @example { name: 'Tennis court' }
 */
export const updateResourceTypeSchema = createResourceTypeSchema

/**
 * A type of resource as the API returns it ({@link ResourceType}).
 */
export const resourceTypeSchema = z.object({
  id: z.int().positive(),
  name: z.string(),
  isApproved: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
}) satisfies z.ZodType<ResourceType>

//#endregion

//#region Requests

/**
 * Query of `GET /resources`: the business whose resources to list.
 * The id comes as text in the URL and is read as a positive integer. Unknown parameters are rejected.
 *
 * @example { businessId: 7 }
 */
export const listResourcesSchema = z.strictObject({
  businessId: idParamsSchema.shape.id,
})

/**
 * Body of `POST /resources`: the resource to add to the business `businessId`.
 * `typeId` is one of `GET /resources/types`. Its name is unique in the business. `capacity` is how many people
 * it is for, `1` unless given. Unknown fields are rejected.
 *
 * @example { businessId: 7, typeId: 3, name: 'Court 2', capacity: 4 }
 */
export const createResourceSchema = z.strictObject({
  businessId: z.int().min(1).max(2_147_483_647),
  name: z.string().trim().min(1).max(100),
  typeId: z.int().min(1).max(2_147_483_647),
  capacity: z.int().min(1).max(1_000).default(1),
})

/**
 * Body of `PATCH /resources/:id`: only the fields sent are changed. A resource stays in its business,
 * and keeps its type.
 * Unknown fields are rejected.
 *
 * @example { capacity: 6 }
 */
export const updateResourceSchema = z
  .strictObject({
    name: createResourceSchema.shape.name,
    capacity: createResourceSchema.shape.capacity.unwrap(),
  })
  .partial()

//#endregion

//#region Responses

/**
 * A resource as the API returns it ({@link Resource}).
 */
export const resourceSchema = z.object({
  id: z.int().positive(),
  businessId: z.int().positive(),
  type: resourceTypeSchema.pick({ id: true, name: true }),
  name: z.string(),
  capacity: z.int().positive(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
}) satisfies z.ZodType<Resource>

//#endregion
