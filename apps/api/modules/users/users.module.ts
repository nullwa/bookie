import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { UserSessionEntity } from '@/modules/users/entities/user-session.entity'
import { UserTokenEntity } from '@/modules/users/entities/user-token.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'
import { UsersController } from '@/modules/users/users.controller'
import { UsersService } from '@/modules/users/users.service'
import { UsersTasks } from '@/modules/users/users.task'

/**
 * Accounts, their sessions (devices) and refresh tokens.
 * Registers the `users`, `user_sessions` and `user_tokens` repositories and exports {@link UsersService},
 * the only way other modules (auth first of all) reach them. Its routes (`/users`,
 * {@link UsersController}) manage accounts, and {@link UsersTasks} deletes expired sessions and
 * accounts never verified.
 */
@Module({
  imports: [TypeOrmModule.forFeature([UserEntity, UserSessionEntity, UserTokenEntity])],
  controllers: [UsersController],
  providers: [UsersService, UsersTasks],
  exports: [UsersService],
})
export class UsersModule {}
