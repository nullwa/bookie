import { loginSchema, refreshTokenSchema, registerSchema } from '../../schemas/auth.schema.ts'
import { createZodDto } from '../create-zod-dto.ts'

/**
 * Body of `POST /auth/register`.
 * Validated by {@link registerSchema}: the email comes out trimmed and lowercased, and `role`
 * defaults to `client`.
 */
export class RegisterDto extends createZodDto(registerSchema) {}

/**
 * Body of `POST /auth/login`.
 * Validated by {@link loginSchema}.
 */
export class LoginDto extends createZodDto(loginSchema) {}

/**
 * Body of `POST /auth/refresh` and `POST /auth/logout`.
 * Validated by {@link refreshTokenSchema}.
 */
export class RefreshTokenDto extends createZodDto(refreshTokenSchema) {}
