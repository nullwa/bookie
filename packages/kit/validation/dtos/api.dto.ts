import { idParamsSchema } from '../../schemas/api.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

/**
 * Route parameters of a route about one record (`/users/:id`), for `@Param()`.
 * Validated by {@link idParamsSchema}: `id` comes out as a positive integer.
 */
export class IdParamsDto extends createZodDto(idParamsSchema) {}
