import { Injectable } from '@nestjs/common'

import type { RegisterInput, User } from '@bookie/kit'

import { UsersService } from '@/modules/users/users.service'

@Injectable()
export class AuthService {
  constructor(private readonly users: UsersService) {}

  /** Creates a client or owner account and returns it, without its password. Sessions come with login. */
  register(input: RegisterInput): Promise<User> {
    return this.users.create(input)
  }
}
