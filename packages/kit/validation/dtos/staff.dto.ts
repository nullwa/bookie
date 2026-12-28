import { createStaffSchema, listStaffSchema, resetStaffPasswordSchema, updateStaffSchema } from '../../schemas/staff.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

/**
 * Query of `GET /staff`, for `@Query()`.
 * Validated by {@link listStaffSchema}: `businessId` comes out as a positive integer.
 */
export class ListStaffDto extends createZodDto(listStaffSchema) {}

/**
 * Body of `POST /staff`.
 * Validated by {@link createStaffSchema}: the username comes out trimmed and lowercased, and `role`
 * defaults to `staff`.
 */
export class CreateStaffDto extends createZodDto(createStaffSchema) {}

/**
 * Body of `PATCH /staff/:id`.
 * Validated by {@link updateStaffSchema}.
 */
export class UpdateStaffDto extends createZodDto(updateStaffSchema) {}

/**
 * Body of `POST /staff/:id/reset-password`.
 * Validated by {@link resetStaffPasswordSchema}.
 */
export class ResetStaffPasswordDto extends createZodDto(resetStaffPasswordSchema) {}
