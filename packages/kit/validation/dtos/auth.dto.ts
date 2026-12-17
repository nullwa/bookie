import { loginSchema, refreshTokenSchema, registerSchema } from '../../schemas/auth.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

export class RegisterDto extends createZodDto(registerSchema) {}

export class LoginDto extends createZodDto(loginSchema) {}

export class RefreshTokenDto extends createZodDto(refreshTokenSchema) {}
