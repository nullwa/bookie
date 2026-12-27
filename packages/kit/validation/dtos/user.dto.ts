import { createUserSchema, updatePlanSchema, updateUserSchema } from '../../schemas/user.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

/**
 * Body of a request that creates an account of any role (staff invites, seeding).
 * Validated by {@link createUserSchema}: the email comes out trimmed and lowercased, and `role`
 * defaults to `client`.
 */
export class CreateUserDto extends createZodDto(createUserSchema) {}

/**
 * Body of a request that changes a user's profile: only the fields sent are changed.
 * Validated by {@link updateUserSchema}.
 */
export class UpdateUserDto extends createZodDto(updateUserSchema) {}

/**
 * Body of `PATCH /users/:id/plan`.
 * Validated by {@link updatePlanSchema}.
 */
export class UpdatePlanDto extends createZodDto(updatePlanSchema) {}
