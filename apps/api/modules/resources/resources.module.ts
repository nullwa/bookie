import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { StaffModule } from '@/modules/staff/staff.module'
import { ResourceTypeEntity } from '@/modules/resources/entities/resource-type.entity'
import { ResourceEntity } from '@/modules/resources/entities/resource.entity'
import { ResourcesController } from '@/modules/resources/resources.controller'
import { ResourcesService } from '@/modules/resources/resources.service'

/**
 * What customers book instead of someone's time: tables, rooms, courts...
 * Registers the `resources` and `resource_types` repositories, and the routes of {@link ResourcesController}.
 */
@Module({
  imports: [TypeOrmModule.forFeature([ResourceEntity, ResourceTypeEntity]), StaffModule],
  controllers: [ResourcesController],
  providers: [ResourcesService],
})
export class ResourcesModule {}
