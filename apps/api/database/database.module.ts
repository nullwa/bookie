import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { TypeOrmModule } from '@nestjs/typeorm'

import type { Env } from '@/config/env.config'
import { databaseConfig } from '@/config/database.config'

/**
 * Connects to PostgreSQL once for the whole app.
 * The app doesn't start if Postgres is down or the credentials are wrong, and the connection closes
 * on shutdown.
 *
 * Feature modules then register their entities with `TypeOrmModule.forFeature([...])` and inject
 * repositories with `@InjectRepository(Entity)`. Store instants as `timestamptz`; convert to a
 * business's timezone in code.
 */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        ...databaseConfig({
          DATABASE_URL: config.get('DATABASE_URL', { infer: true }),
          DATABASE_SYNC: config.get('DATABASE_SYNC', { infer: true }),
        }),
        // Fail fast instead of retrying for ~30 seconds.
        retryAttempts: 0,
      }),
    }),
  ],
})
export class DatabaseModule {}
