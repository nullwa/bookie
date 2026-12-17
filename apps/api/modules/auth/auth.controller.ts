import { Body, Controller, Get, Post } from '@nestjs/common'

import { RegisterDto } from '@bookie/kit'
import type { User } from '@bookie/kit'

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
  register(@Body() body: RegisterDto): Promise<User> {
    return this.auth.register(body)
  }

  /** The signed-in user's profile. */
  @Get('me')
  profile(@CurrentUser() user: AuthUser): Promise<User> {
    return this.auth.profile(user.id)
  }
}
