import { Body, Controller, Post } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { RegisterDto } from '@bookie/kit'

import { AuthService } from '@/modules/auth/auth.service'
import { UserEntity } from '@/modules/users/user.entity'

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Creates an account (client by default, or owner) and returns it, without its password. */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  register(@Body() body: RegisterDto): Promise<Omit<UserEntity, 'password'>> {
    return this.auth.register(body)
  }
}
