import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { UserTokenEntity } from '@/modules/users/user-token.entity'
import { UserEntity } from '@/modules/users/user.entity'
import { UsersService } from '@/modules/users/users.service'

@Module({
  imports: [TypeOrmModule.forFeature([UserEntity, UserTokenEntity])],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
