import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { AvailabilityController } from '@/modules/availability/availability.controller'
import { AvailabilityService } from '@/modules/availability/availability.service'
import { AvailabilityEntity } from '@/modules/availability/entities/availability.entity'
import { StaffModule } from '@/modules/staff/staff.module'

/**
 * The calendar of businesses (opening hours and blocked times), and when their services can be booked.
 * Registers the `availabilities` repository, and the routes of {@link AvailabilityController}. Exports
 * {@link AvailabilityService}: a booking takes one of the times it gives.
 */
@Module({
  imports: [TypeOrmModule.forFeature([AvailabilityEntity]), StaffModule],
  controllers: [AvailabilityController],
  providers: [AvailabilityService],
  exports: [AvailabilityService],
})
export class AvailabilityModule {}
