import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import type { User, UserRole } from '@bookie/kit'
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
   */
  create(input: CreateUserInput): Promise<UserEntity> {
    return this.users.save(this.users.create(input))
  }
}

/**
 * What the API may show of a user: everything but the password and the Google id.
 * `?? null`: after an insert, TypeORM leaves nullable columns that weren't set as undefined.
 */
export function toUser(user: UserEntity): User {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    abilities: user.abilities,
    avatarUrl: user.avatarUrl ?? null,
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  }
}
