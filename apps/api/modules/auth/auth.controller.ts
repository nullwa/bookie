import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Res } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { ApiTags } from '@nestjs/swagger'
import type { Response } from 'express'

import { ChangePasswordDto, ForgotPasswordDto, LoginDto, RefreshTokenDto, RegisterDto, ResendVerificationDto, ResetPasswordDto, authResponseSchema, emailVerificationPage, userSchema } from '@bookie/kit'
import type { AuthResponse, AuthUser, User } from '@bookie/kit'

import { ApiDoc, ApiPage } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { Public } from '@/common/decorators/public.decorator'
import { StrictThrottle } from '@/common/decorators/strict-throttle.decorator'
import type { Env } from '@/config/env.config'
import { AuthService } from '@/modules/auth/auth.service'

/**
 * Routes under `/auth`, all public but `logout-all` and `me`.
 * Each route's `@ApiDoc` (`@ApiPage` for the HTML page) is what the docs show; the work is done by
 * {@link AuthService}.
 */
@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly _authService: AuthService,
    private readonly _configService: ConfigService<Env, true>
  ) {}

  /** #region Sign in */

  /**
   * `POST /auth/register`: creates an account and emails it a verification link ({@link AuthService#register}).
   * Limited to 5 accounts a minute per IP address.
   *
   * @param dto The new account.
   * @returns The new user.
   */
  @ApiDoc({
    summary: 'Register',
    description:
      "Creates an account, as a client (the default) or a business owner, and emails it a link that verifies the address: returns the new user, without tokens. Signing in works once the address is verified. Managers, staff and admins can't register themselves. In development without MAIL_HOST, the email is written to the API's log. Limited to 5 accounts a minute per IP address.",
    status: HttpStatus.CREATED,
    response: userSchema,
    errors: ['EMAIL_ALREADY_USED'],
  })
  @Public()
  @StrictThrottle()
  @Post('register')
  register(@Body() dto: RegisterDto): Promise<User> {
    return this._authService.register(dto)
  }

  /**
   * `POST /auth/login`: signs in with an email and password ({@link AuthService#login}).
   * Limited to 5 attempts a minute per IP address.
   *
   * @param dto The email and password.
   * @returns A new pair of tokens and the user.
   */
  @ApiDoc({
    summary: 'Sign in',
    description:
      "Checks the email and password, and returns a pair of tokens and the user. A wrong password and an unknown email get the same answer. An account whose email address isn't verified yet gets EMAIL_NOT_VERIFIED, and a new verification link (at most one a minute). Limited to 5 attempts a minute per IP address.",
    response: authResponseSchema,
    errors: ['INVALID_CREDENTIALS', 'ACCOUNT_DEACTIVATED', 'EMAIL_NOT_VERIFIED'],
  })
  @Public()
  @StrictThrottle()
  @HttpCode(HttpStatus.OK)
  @Post('login')
  login(@Body() dto: LoginDto): Promise<AuthResponse> {
    return this._authService.login(dto)
  }

  /**
   * `POST /auth/refresh`: swaps a refresh token for a new pair ({@link AuthService#refresh}).
   *
   * @param dto The refresh token.
   * @returns A new pair of tokens and the user.
   */
  @ApiDoc({
    summary: 'Refresh the tokens',
    description: 'Swaps a refresh token for a new pair, once the access token has expired (TOKEN_EXPIRED). A refresh token works once: keep the new one. Sending a used one again counts as a theft and signs the user out of every device.',
    response: authResponseSchema,
    errors: ['UNAUTHORIZED', 'ACCOUNT_DEACTIVATED', 'EMAIL_NOT_VERIFIED'],
  })
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto): Promise<AuthResponse> {
    return this._authService.refresh(dto.refreshToken)
  }

  /** #endregion */

  /** #region Email verification */

  /**
   * `GET /auth/verify-email`: the link in the verification email ({@link AuthService#verifyEmail}).
   * Opened in a browser, so it answers with an HTML page, not JSON: `200` when verified, `400` for a
   * link that isn't valid. Never cached, since its address holds the token.
   *
   * @param token The token from the link.
   * @param response The Express response, to send the page.
   */
  @ApiPage({
    summary: 'Verify an email address',
    description:
      'The link in the verification email. Opened in a browser: verifies the address and answers with an HTML page that says whether it worked. Opening it again is fine. An expired link gets a page that asks to sign in, which sends a new one.',
    query: { token: 'The token from the link in the email.' },
    pages: { [HttpStatus.OK]: 'Verified: a page that says so.', [HttpStatus.BAD_REQUEST]: "The link isn't valid or has expired: a page that says so." },
  })
  @Public()
  @Get('verify-email')
  async verifyEmail(@Query('token') token: unknown, @Res() response: Response): Promise<void> {
    const verified = typeof token === 'string' && (await this._authService.verifyEmail(token))
    response
      .status(verified ? HttpStatus.OK : HttpStatus.BAD_REQUEST)
      .set('Cache-Control', 'no-store')
      .type('html')
      .send(emailVerificationPage(verified, this._configService.get('MAIL_FRONTEND_URL', { infer: true })))
  }

  /**
   * `POST /auth/resend-verification`: emails a new verification link ({@link AuthService#resendVerification}).
   * Limited to 5 requests a minute per IP address.
   *
   * @param dto The email address.
   */
  @ApiDoc({
    summary: 'Resend the verification email',
    description:
      "Emails a new verification link to an account whose address isn't verified yet, e.g. after EMAIL_NOT_VERIFIED at sign-in or once the link has expired. Answers the same for any address, so it doesn't reveal which ones have an account. An address gets at most one email a minute (AUTH_EMAIL_VERIFICATION_COOLDOWN): requests in between send nothing. Limited to 5 requests a minute per IP address.",
  })
  @Public()
  @StrictThrottle()
  @HttpCode(HttpStatus.OK)
  @Post('resend-verification')
  resendVerification(@Body() dto: ResendVerificationDto): Promise<void> {
    return this._authService.resendVerification(dto)
  }

  /** #endregion */

  /** #region Password */

  /**
   * `POST /auth/change-password`: changes the signed-in user's password ({@link AuthService#changePassword}).
   * Signs the other devices out and gives this one new tokens. Limited to 5 requests a minute per IP
   * address.
   *
   * @param user The signed-in user.
   * @param dto The current and the new password.
   * @returns The user and a new pair of tokens for this device.
   */
  @ApiDoc({
    summary: 'Change the password',
    description:
      'Changes the password of the signed-in user, who gives the current one. Every refresh token is revoked, so the other devices are signed out; this one gets a new pair of tokens, to use in place of the old. The user is emailed that their password was changed. Limited to 5 requests a minute per IP address.',
    response: authResponseSchema,
    errors: ['WRONG_PASSWORD', 'ACCOUNT_DEACTIVATED'],
  })
  @StrictThrottle()
  @HttpCode(HttpStatus.OK)
  @Post('change-password')
  changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto): Promise<AuthResponse> {
    return this._authService.changePassword(user.id, dto)
  }

  /**
   * `POST /auth/forgot-password`: emails a password reset link ({@link AuthService#forgotPassword}).
   * Limited to 5 requests a minute per IP address.
   *
   * @param dto The email address.
   */
  @ApiDoc({
    summary: 'Forgot password',
    description:
      "Emails a link to choose a new password. The link opens the web app (MAIL_FRONTEND_URL/reset-password?token=…), whose form sends the token to POST /auth/reset-password. Answers the same for any address, so it doesn't reveal which ones have an account. An address gets at most one email a minute (AUTH_EMAIL_COOLDOWN). Limited to 5 requests a minute per IP address.",
  })
  @Public()
  @StrictThrottle()
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto): Promise<void> {
    return this._authService.forgotPassword(dto)
  }

  /**
   * `POST /auth/reset-password`: sets a new password with the token of a reset link ({@link AuthService#resetPassword}).
   * Limited to 5 requests a minute per IP address.
   *
   * @param dto The token and the new password.
   */
  @ApiDoc({
    summary: 'Reset the password',
    description:
      'Sets a new password with the token from the reset link, then signs the user out of every device: they sign in again with the new password. The user is emailed that their password was changed. The link works once, and marks the email address verified. Limited to 5 requests a minute per IP address.',
    errors: ['RESET_TOKEN_INVALID'],
  })
  @Public()
  @StrictThrottle()
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    return this._authService.resetPassword(dto)
  }

  /** #endregion */

  /** #region Sign out */

  /**
   * `POST /auth/logout`: revokes one refresh token ({@link AuthService#logout}).
   *
   * @param dto The refresh token to revoke.
   */
  @ApiDoc({
    summary: 'Sign out',
    description: 'Revokes the refresh token, so it can no longer get new tokens. An unknown or already revoked token is accepted too. The access token stays valid until it expires: forget it on the client.',
  })
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  logout(@Body() dto: RefreshTokenDto): Promise<void> {
    return this._authService.logout(dto.refreshToken)
  }

  /**
   * `POST /auth/logout-all`: revokes every refresh token of the signed-in user ({@link AuthService#logoutAll}).
   *
   * @param user The signed-in user, from the access token.
   */
  @ApiDoc({
    summary: 'Sign out everywhere',
    description: "Revokes every refresh token of the signed-in user, on every device, this one's included: none of them can get new tokens. Access tokens already given stay valid until they expire: forget this one on the client.",
  })
  @HttpCode(HttpStatus.OK)
  @Post('logout-all')
  logoutAll(@CurrentUser() user: AuthUser): Promise<void> {
    return this._authService.logoutAll(user.id)
  }

  /** #endregion */

  /** #region Profile */

  /**
   * `GET /auth/me`: the signed-in user, read from the database ({@link AuthService#profile}).
   *
   * @param user The signed-in user, from the access token.
   * @returns The user, up to date.
   */
  @ApiDoc({
    summary: 'My profile',
    description: 'The signed-in user, read from the database: always up to date, unlike the role and abilities inside the access token.',
    response: userSchema,
    errors: ['ACCOUNT_DEACTIVATED'],
  })
  @Get('me')
  profile(@CurrentUser() user: AuthUser): Promise<User> {
    return this._authService.profile(user.id)
  }

  /** #endregion */
}
