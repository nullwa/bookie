import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { DrizzleModule } from '@nestjs/drizzle'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'

import type { Env } from '@/config/env.config'
import * as schema from '@/database/schema'

/**
 * Registers one PostgreSQL connection pool for the whole app (global: inject it anywhere with
 * `@InjectDrizzle()`). The pool is closed on app shutdown by @nestjs/drizzle.
 */
@Module({
  imports: [
    DrizzleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: async (config: ConfigService<Env, true>) => {
        const pool = new Pool({
          connectionString: config.get('DATABASE_URL', { infer: true }),
          max: 10,
        })

        // Fail at startup, not on the first request, if Postgres is down or the credentials are wrong.
        await pool.query('SELECT 1')

        // casing: TypeScript keys stay camelCase (createdAt), columns are snake_case (created_at).
        // Store instants as `timestamp with time zone` (timestamptz); convert to a business's timezone in code.
        return { db: drizzle({ client: pool, schema, casing: 'snake_case' }) }
      },
    }),
  ],
})
export class DatabaseModule {}
