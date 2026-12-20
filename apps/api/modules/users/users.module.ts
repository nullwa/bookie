import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { UserTokenEntity } from '@/modules/users/entities/user-token.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'
import { UsersController } from '@/modules/users/users.controller'
import { UsersService } from '@/modules/users/users.service'
import { UsersTasks } from '@/modules/users/users.tasks'

/**
 * Accounts and their refresh tokens.
 * Registers the `users` and `user_tokens` repositories and exports {@link UsersService}, the only way
 * other modules (auth first of all) reach them. Its routes (`/users`, {@link UsersController}) manage
 * accounts, and {@link UsersTasks} deletes the expired refresh tokens.
 */
@Module({
  imports: [TypeOrmModule.forFeature([UserEntity, UserTokenEntity])],
  controllers: [UsersController],
  providers: [UsersService, UsersTasks],
  exports: [UsersService],
})
export class UsersModule {}
