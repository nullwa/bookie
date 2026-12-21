import { changePasswordSchema, deleteAccountSchema, forgotPasswordSchema, loginSchema, refreshTokenSchema, registerSchema, resendVerificationSchema, resetPasswordSchema } from '../../schemas/auth.schema.ts'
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

/**
 * Body of `POST /auth/resend-verification`.
 * Validated by {@link resendVerificationSchema}.
 */
export class ResendVerificationDto extends createZodDto(resendVerificationSchema) {}

/**
 * Body of `POST /auth/forgot-password`.
 * Validated by {@link forgotPasswordSchema}.
 */
export class ForgotPasswordDto extends createZodDto(forgotPasswordSchema) {}

/**
 * Body of `POST /auth/reset-password`.
 * Validated by {@link resetPasswordSchema}.
 */
export class ResetPasswordDto extends createZodDto(resetPasswordSchema) {}

/**
 * Body of `POST /auth/change-password`.
 * Validated by {@link changePasswordSchema}.
 */
export class ChangePasswordDto extends createZodDto(changePasswordSchema) {}

/**
 * Body of `POST /auth/delete-account`.
 * Validated by {@link deleteAccountSchema}.
 */
export class DeleteAccountDto extends createZodDto(deleteAccountSchema) {}
