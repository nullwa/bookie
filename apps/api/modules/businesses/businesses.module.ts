import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { BusinessesController } from '@/modules/businesses/businesses.controller'
import { BusinessesService } from '@/modules/businesses/businesses.service'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { PicturesModule } from '@/modules/pictures/pictures.module'

/**
 * Businesses, one per owner, or several on the Enterprise plan.
 * Registers the `businesses` repository and exports {@link BusinessesService}, the only way other
 * modules reach it. Its routes (`/businesses`, {@link BusinessesController}) are for owners, their staff for the customers, and
 * anyone to browse.
 */
@Module({
  imports: [TypeOrmModule.forFeature([BusinessEntity]), PicturesModule],
  controllers: [BusinessesController],
  providers: [BusinessesService],
  exports: [BusinessesService],
})
export class BusinessesModule {}
