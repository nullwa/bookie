import { Injectable } from '@nestjs/common'
import type { RegisterInput, User } from '@bookie/kit'

import { UsersService, toUser } from '@/modules/users/users.service'

@Injectable()
export class AuthService {
  constructor(private readonly users: UsersService) {}

  /** Creates a client or owner account. Sessions (cookies) are added with the login step. */
  async register(input: RegisterInput): Promise<User> {
    const user = await this.users.create(input)
    return toUser(user)
  }
}
