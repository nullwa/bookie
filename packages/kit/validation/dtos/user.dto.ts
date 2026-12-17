import { createUserSchema, updateUserSchema } from '../../schemas/user.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

export class CreateUserDto extends createZodDto(createUserSchema) {}

export class UpdateUserDto extends createZodDto(updateUserSchema) {}
