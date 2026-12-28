import { createStaffSchema, resetStaffPasswordSchema, staffParamsSchema, updateStaffSchema } from '../../schemas/staff.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

/**
 * Route parameters of `/businesses/:id/staff/:staffId`, for `@Param()`.
 * Validated by {@link staffParamsSchema}.
 */
export class StaffParamsDto extends createZodDto(staffParamsSchema) {}

/**
 * Body of `POST /businesses/:id/staff`.
 * Validated by {@link createStaffSchema}: the username comes out trimmed and lowercased, and `role`
 * defaults to `staff`.
 */
export class CreateStaffDto extends createZodDto(createStaffSchema) {}

/**
 * Body of `PATCH /businesses/:id/staff/:staffId`.
 * Validated by {@link updateStaffSchema}.
 */
export class UpdateStaffDto extends createZodDto(updateStaffSchema) {}

/**
 * Body of `POST /businesses/:id/staff/:staffId/reset-password`.
 * Validated by {@link resetStaffPasswordSchema}.
 */
export class ResetStaffPasswordDto extends createZodDto(resetStaffPasswordSchema) {}
