import { Body, Controller, Post } from '@nestjs/common'

import { RegisterDto } from '@bookie/kit'
import type { User } from '@bookie/kit'

import { AuthService } from '@/modules/auth/auth.service'

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Creates an account (client by default, or owner) and returns it, without its password. */
  @Post('register')
  register(@Body() body: RegisterDto): Promise<User> {
    return this.auth.register(body)
  }
}
