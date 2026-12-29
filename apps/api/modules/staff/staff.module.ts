import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { StaffEntity } from '@/modules/staff/entities/staff.entity'
import { StaffController } from '@/modules/staff/staff.controller'
import { StaffService } from '@/modules/staff/staff.service'
import { UsersModule } from '@/modules/users/users.module'

/**
 * The people who work for a business.
 * Registers the `staff` repository, and the routes of {@link StaffController}.
 */
@Module({
  imports: [TypeOrmModule.forFeature([StaffEntity]), UsersModule],
  controllers: [StaffController],
  providers: [StaffService],
  exports: [StaffService],
})
export class StaffModule {}
