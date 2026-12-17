import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'

import { LoginDto, RefreshTokenDto, RegisterDto } from '@bookie/kit'
import type { AuthResponse, AuthUser, User } from '@bookie/kit'

import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { Public } from '@/common/decorators/public.decorator'
import { AuthService } from '@/modules/auth/auth.service'

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly _authService: AuthService) {}

  /** Creates an account (client by default, or owner) and signs it in: returns its tokens and the user. */
  @Public()
  @Post('register')
  register(@Body() dto: RegisterDto): Promise<AuthResponse> {
    return this._authService.register(dto)
  }

  /** Signs in: returns the access and refresh tokens, and the user. 5 attempts a minute per IP, against guessing. */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  login(@Body() dto: LoginDto): Promise<AuthResponse> {
    return this._authService.login(dto)
  }

  /** Swaps a refresh token for a new pair of tokens. Public: the access token has usually expired by then. */
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto): Promise<AuthResponse> {
    return this._authService.refresh(dto.refreshToken)
  }

  /** Signs out: the refresh token can no longer be used. Public, for the same reason as refresh. */
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  logout(@Body() dto: RefreshTokenDto): Promise<void> {
    return this._authService.logout(dto.refreshToken)
  }

  /** The signed-in user's profile. */
  @Get('me')
  profile(@CurrentUser() user: AuthUser): Promise<User> {
    return this._authService.profile(user.id)
  }
}
