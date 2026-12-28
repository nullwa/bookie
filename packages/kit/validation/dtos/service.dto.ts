import { createServiceSchema, listServicesSchema, updateServiceSchema } from '../../schemas/service.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

/**
 * Query of `GET /services`, for `@Query()`.
 * Validated by {@link listServicesSchema}: `businessId` comes out as a positive integer.
 */
export class ListServicesDto extends createZodDto(listServicesSchema) {}

/**
 * Body of `POST /services`.
 * Validated by {@link createServiceSchema}: `isActive` defaults to `true`.
 */
export class CreateServiceDto extends createZodDto(createServiceSchema) {}

/**
 * Body of `PATCH /services/:id`: only the fields sent are changed.
 * Validated by {@link updateServiceSchema}.
 */
export class UpdateServiceDto extends createZodDto(updateServiceSchema) {}
