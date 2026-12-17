import { Injectable } from '@nestjs/common'

import type { RegisterInput, User } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { UsersService } from '@/modules/users/users.service'

@Injectable()
export class AuthService {
  constructor(private readonly users: UsersService) {}

  /** Creates a client or owner account and returns it, without its password. Sessions come with login. */
  register(input: RegisterInput): Promise<User> {
    return this.users.create(input)
  }

  /**
   * The signed-in user's profile, read from the database (the access token only carries the id,
   * role and abilities). A token whose account was deleted or deactivated since: 401 UNAUTHORIZED.
   */
  async profile(userId: number): Promise<User> {
    const user = await this.users.findById(userId)
    if (!user?.isActive) throw new ApiException('UNAUTHORIZED')
    return user
  }
}
