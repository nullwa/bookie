import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'

import { LoginDto, RefreshTokenDto, RegisterDto, authResponseSchema, userSchema } from '@bookie/kit'
import type { AuthResponse, AuthUser, User } from '@bookie/kit'

import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { Public } from '@/common/decorators/public.decorator'
import { AuthService } from '@/modules/auth/auth.service'

/**
 * Routes under `/auth`, all public but `logout-all` and `me`.
 * Each route's `@ApiDoc` is what Swagger shows; the work is done by {@link AuthService}.
 */
@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly _authService: AuthService) {}

  /** #region Sign in */

  /**
   * `POST /auth/register`: creates an account and signs it in ({@link AuthService.register}).
   *
   * @param dto The new account.
   * @returns A new pair of tokens and the user.
   */
  @ApiDoc({
    summary: 'Register',
    description: "Creates an account, as a client (the default) or a business owner, and signs it in: returns a pair of tokens and the new user. Managers, staff and admins can't register themselves.",
    status: HttpStatus.CREATED,
    response: authResponseSchema,
    errors: ['EMAIL_ALREADY_USED'],
  })
  @Public()
  @Post('register')
  register(@Body() dto: RegisterDto): Promise<AuthResponse> {
    return this._authService.register(dto)
  }

  /**
   * `POST /auth/login`: signs in with an email and password ({@link AuthService.login}).
   * Limited to 5 attempts a minute per IP address.
   *
   * @param dto The email and password.
   * @returns A new pair of tokens and the user.
   */
  @ApiDoc({
    summary: 'Sign in',
    description: 'Checks the email and password, and returns a pair of tokens and the user. A wrong password and an unknown email get the same answer. Limited to 5 attempts a minute per IP address.',
    response: authResponseSchema,
    errors: ['INVALID_CREDENTIALS', 'ACCOUNT_DEACTIVATED'],
  })
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  login(@Body() dto: LoginDto): Promise<AuthResponse> {
    return this._authService.login(dto)
  }

  /**
   * `POST /auth/refresh`: swaps a refresh token for a new pair ({@link AuthService.refresh}).
   *
   * @param dto The refresh token.
   * @returns A new pair of tokens and the user.
   */
  @ApiDoc({
    summary: 'Refresh the tokens',
    description: 'Swaps a refresh token for a new pair, once the access token has expired (TOKEN_EXPIRED). A refresh token works once: keep the new one. Sending a used one again counts as a theft and signs the user out of every device.',
    response: authResponseSchema,
    errors: ['UNAUTHORIZED', 'ACCOUNT_DEACTIVATED'],
  })
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto): Promise<AuthResponse> {
    return this._authService.refresh(dto.refreshToken)
  }

  /** #endregion */

  /** #region Sign out */

  /**
   * `POST /auth/logout`: revokes one refresh token ({@link AuthService.logout}).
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
   * `POST /auth/logout-all`: revokes every refresh token of the signed-in user ({@link AuthService.logoutAll}).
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
   * `GET /auth/me`: the signed-in user, read from the database ({@link AuthService.profile}).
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
