import { createServiceSchema, serviceParamsSchema, updateServiceSchema } from '../../schemas/service.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

/**
 * Route parameters of `/businesses/:id/services/:serviceId`, for `@Param()`.
 * Validated by {@link serviceParamsSchema}.
 */
export class ServiceParamsDto extends createZodDto(serviceParamsSchema) {}

/**
 * Body of `POST /businesses/:id/services`.
 * Validated by {@link createServiceSchema}: `isActive` defaults to `true`.
 */
export class CreateServiceDto extends createZodDto(createServiceSchema) {}

/**
 * Body of `PATCH /businesses/:id/services/:serviceId`: only the fields sent are changed.
 * Validated by {@link updateServiceSchema}.
 */
export class UpdateServiceDto extends createZodDto(updateServiceSchema) {}
