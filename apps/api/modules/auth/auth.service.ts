import { Injectable } from '@nestjs/common'

import type { RegisterInput } from '@bookie/kit'

import { UsersService } from '@/modules/users/users.service'
import { UserEntity } from '@/modules/users/user.entity'

@Injectable()
export class AuthService {
  constructor(private readonly users: UsersService) {}

  /** Creates a client or owner account and returns it, without its password. Sessions come with login. */
  register(input: RegisterInput): Promise<Omit<UserEntity, 'password'>> {
    return this.users.create(input)
  }
}
