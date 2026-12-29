import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { BusinessesController } from '@/modules/businesses/businesses.controller'
import { BusinessesService } from '@/modules/businesses/businesses.service'
import { BusinessesTasks } from '@/modules/businesses/businesses.task'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { MailModule } from '@/modules/mail/mail.module'
import { PicturesModule } from '@/modules/pictures/pictures.module'
import { UsersModule } from '@/modules/users/users.module'

/**
 * Businesses, one per owner, or several on the Enterprise plan.
 * Registers the `businesses` repository and exports {@link BusinessesService}, the only way other
 * modules reach it. Its routes (`/businesses`, {@link BusinessesController}) are for owners, their staff for the customers, and
 * anyone to browse. {@link BusinessesTasks} deletes those left paused.
 */
@Module({
  imports: [TypeOrmModule.forFeature([BusinessEntity]), MailModule, PicturesModule, UsersModule],
  controllers: [BusinessesController],
  providers: [BusinessesService, BusinessesTasks],
  exports: [BusinessesService],
})
export class BusinessesModule {}
