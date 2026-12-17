import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import type { User, UserRole } from '@bookie/kit'

import { UserEntity } from '@/modules/users/user.entity'

export interface CreateUserInput {
  email: string
  password: string
  firstName: string
  lastName: string
  role: UserRole
}

@Injectable()
export class UsersService {
  constructor(@InjectRepository(UserEntity) private readonly users: Repository<UserEntity>) {}

  /**
   * Creates an account. The entity hashes the password and gives the role's abilities before the insert.
   * A taken email fails on the users_email_unique constraint: the exception filter answers it as
   * EMAIL_ALREADY_USED (PG_CONSTRAINT_ERRORS in @bookie/kit).
   *
   * Returns the user reloaded from the database, so every column (defaults included) is filled.
   */
  async create(input: CreateUserInput): Promise<User> {
    const user: UserEntity = await this.users.save(this.users.create(input))
    return user.to()
  }

  /** The user with this id, or null if there is none. */
  async findById(id: number): Promise<User | null> {
    const user = await this.users.findOneBy({ id })
    return user?.to() ?? null
  }
}
