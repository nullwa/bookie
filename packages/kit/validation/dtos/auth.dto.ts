import { registerSchema } from '../../schemas/auth.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

export class RegisterDto extends createZodDto(registerSchema) {}
