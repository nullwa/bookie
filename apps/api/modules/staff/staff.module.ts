import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { BusinessStaffController } from '@/modules/staff/business-staff.controller'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'
import { StaffController } from '@/modules/staff/staff.controller'
import { StaffService } from '@/modules/staff/staff.service'

/**
 * The people who work for a business.
 * Registers the `staff` repository. {@link BusinessStaffController} manages a
 * business's staff, {@link StaffController} is for the people themselves.
 */
@Module({
  imports: [TypeOrmModule.forFeature([StaffEntity])],
  controllers: [BusinessStaffController, StaffController],
  providers: [StaffService],
  exports: [StaffService],
})
export class StaffModule {}
