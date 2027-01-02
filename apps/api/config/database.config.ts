import type { DataSourceOptions } from 'typeorm'

import { SnakeNamingStrategy } from '@/common/strategies/snake-naming.strategy'
import type { Env } from '@/config/env.config'
import { AvailabilityEntity } from '@/modules/availability/entities/availability.entity'
import { BookingEntity } from '@/modules/bookings/entities/booking.entity'
import { BlockedCustomerEntity } from '@/modules/businesses/entities/blocked-customer.entity'
import { BusinessPhotoEntity } from '@/modules/businesses/entities/business-photo.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ResourceTypeEntity } from '@/modules/resources/entities/resource-type.entity'
import { ResourceEntity } from '@/modules/resources/entities/resource.entity'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'
import { LoginAttemptEntity } from '@/modules/users/entities/login-attempt.entity'
import { UserSessionEntity } from '@/modules/users/entities/user-session.entity'
import { UserTokenEntity } from '@/modules/users/entities/user-token.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * Every table of the database. Add a new entity here.
 * They're listed rather than searched for on the disk, since a host such as Vercel bundles the code: the files aren't there.
 */
const ENTITIES = [AvailabilityEntity, BookingEntity, BlockedCustomerEntity, BusinessPhotoEntity, BusinessEntity, ResourceTypeEntity, ResourceEntity, ServiceEntity, StaffEntity, LoginAttemptEntity, UserSessionEntity, UserTokenEntity, UserEntity]

/**
 * The TypeORM settings, built from the validated env.
 * Shared by the app (`DatabaseModule`), the seed script and the test setup, so they agree on entities
 * and naming.
 *
 * @param env The database URL, and whether to sync the tables with the entities.
 * @returns The options for a TypeORM `DataSource`.
 */
export function databaseConfig(env: Pick<Env, 'DATABASE_URL' | 'DATABASE_SYNC'>): DataSourceOptions {
  return {
    type: 'postgres',
    url: env.DATABASE_URL,
    entities: ENTITIES,
    namingStrategy: new SnakeNamingStrategy(),
    uuidExtension: 'pgcrypto',
    synchronize: env.DATABASE_SYNC,
    extra: { max: 10 },
  }
}
