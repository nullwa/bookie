import type { DataSource } from 'typeorm'

import type { CreateUserDto, User } from '@bookie/kit'

import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * Creates an administrator, who can sign in right away: the address is taken as verified.
 * Admins can't register themselves, so this is how the first one is made. An existing account is never
 * promoted: whoever has it may not be who you think.
 *
 * @param dataSource The connection to write through.
 * @param dto The new account, already validated by `createUserSchema`; its `role` is ignored.
 * @returns The admin, with every ability.
 * @throws Error if an account already has this email.
 */
export async function createAdmin(dataSource: DataSource, dto: CreateUserDto): Promise<User> {
  const { email, password, firstName, lastName } = dto
  const repository = dataSource.getRepository(UserEntity)
  if (await repository.existsBy({ email })) throw new Error(`An account already exists with the email ${email}.`)
  return (await repository.save(repository.create({ email, password, firstName, lastName, role: 'admin', emailVerifiedAt: new Date() }))).to()
}
