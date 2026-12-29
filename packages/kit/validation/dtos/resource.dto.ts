import { createResourceSchema, createResourceTypeSchema, listResourcesSchema, updateResourceSchema, updateResourceTypeSchema } from '../../schemas/resource.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

/**
 * Body of `POST /resources/types`.
 * Validated by {@link createResourceTypeSchema}.
 */
export class CreateResourceTypeDto extends createZodDto(createResourceTypeSchema) {}

/**
 * Body of `PATCH /resources/types/:id`.
 * Validated by {@link updateResourceTypeSchema}.
 */
export class UpdateResourceTypeDto extends createZodDto(updateResourceTypeSchema) {}

/**
 * Query of `GET /resources`, for `@Query()`.
 * Validated by {@link listResourcesSchema}: `businessId` comes out as a positive integer.
 */
export class ListResourcesDto extends createZodDto(listResourcesSchema) {}

/**
 * Body of `POST /resources`.
 * Validated by {@link createResourceSchema}: `capacity` defaults to `1`.
 */
export class CreateResourceDto extends createZodDto(createResourceSchema) {}

/**
 * Body of `PATCH /resources/:id`: only the fields sent are changed.
 * Validated by {@link updateResourceSchema}.
 */
export class UpdateResourceDto extends createZodDto(updateResourceSchema) {}
