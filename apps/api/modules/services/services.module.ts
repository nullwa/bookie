import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { ServiceEntity } from '@/modules/services/entities/service.entity'
import { ServicesController } from '@/modules/services/services.controller'
import { ServicesService } from '@/modules/services/services.service'
import { StaffModule } from '@/modules/staff/staff.module'

/**
 * What a business offers, and who performs it.
 * Registers the `services` repository and exports {@link ServicesService}. Its routes
 * (`/businesses/:id/services`, {@link ServicesController}) are for the people of the business.
 */
@Module({
  imports: [TypeOrmModule.forFeature([ServiceEntity]), StaffModule],
  controllers: [ServicesController],
  providers: [ServicesService],
  exports: [ServicesService],
})
export class ServicesModule {}
