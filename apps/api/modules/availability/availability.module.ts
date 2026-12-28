import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { AvailabilityController } from '@/modules/availability/availability.controller'
import { AvailabilityService } from '@/modules/availability/availability.service'
import { AvailabilityEntity } from '@/modules/availability/entities/availability.entity'
import { StaffModule } from '@/modules/staff/staff.module'

/**
 * When businesses are open and their staff work, and when services can be booked.
 * Registers the `availabilities` repository, and the routes of {@link AvailabilityController}.
 */
@Module({
  imports: [TypeOrmModule.forFeature([AvailabilityEntity]), StaffModule],
  controllers: [AvailabilityController],
  providers: [AvailabilityService],
})
export class AvailabilityModule {}
