import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import type { UserRole } from '@bookie/kit'
import { Repository } from 'typeorm'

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
   * Returns the user reloaded from the database, not the saved object: that one still holds the
   * password hash, while a read leaves it out (`select: false`) and fills every column.
   */
  async create(input: CreateUserInput): Promise<Omit<UserEntity, 'password'>> {
    const { id } = await this.users.save(this.users.create(input))
    return this.users.findOneByOrFail({ id })
  }
}
