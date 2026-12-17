import { Body, Controller, Post } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import type { User } from '@bookie/kit'

import { AuthService } from '@/modules/auth/auth.service'
import { RegisterDto } from '@/modules/auth/dto/auth.dto'

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Creates an account (client by default, or owner) and returns it. */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  register(@Body() body: RegisterDto): Promise<User> {
    return this.auth.register(body)
  }
}
