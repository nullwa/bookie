import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { UserTokenEntity } from '@/modules/users/entities/user-token.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'
import { UsersService } from '@/modules/users/users.service'

/**
 * Accounts and their refresh tokens.
 * Registers the `users` and `user_tokens` repositories and exports {@link UsersService}, the only way
 * other modules (auth first of all) reach them. It has no routes of its own.
 */
@Module({
  imports: [TypeOrmModule.forFeature([UserEntity, UserTokenEntity])],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
