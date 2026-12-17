import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'

import { LoginDto, RegisterDto } from '@bookie/kit'
import type { LoginResponse, User } from '@bookie/kit'

import { CurrentUser } from '@/common/decorators/current-user.decorator'
import type { AuthUser } from '@/common/decorators/current-user.decorator'
import { Public } from '@/common/decorators/public.decorator'
import { AuthService } from '@/modules/auth/auth.service'

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Creates an account (client by default, or owner) and returns it, without its password. */
  @Public()
  @Post('register')
  register(@Body() dto: RegisterDto): Promise<User> {
    return this.auth.register(dto)
  }

  /** Signs in: returns the access and refresh tokens, and the user. 5 attempts a minute per IP, against guessing. */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  login(@Body() dto: LoginDto): Promise<LoginResponse> {
    return this.auth.login(dto)
  }

  /** The signed-in user's profile. */
  @Get('me')
  profile(@CurrentUser() user: AuthUser): Promise<User> {
    return this.auth.profile(user.id)
  }
}
