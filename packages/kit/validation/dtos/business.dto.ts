import { createBusinessSchema, updateBusinessSchema } from '../../schemas/business.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

/**
 * Body of `POST /businesses`.
 * Validated by {@link createBusinessSchema}: fields left out come out as `null`, `timezone` as
 * `Africa/Tunis` and `currency` as `TND`.
 */
export class CreateBusinessDto extends createZodDto(createBusinessSchema) {}

/**
 * Body of `PATCH /businesses/mine/:id`: only the fields sent are changed.
 * Validated by {@link updateBusinessSchema}.
 */
export class UpdateBusinessDto extends createZodDto(updateBusinessSchema) {}
