import { join } from 'node:path'

import type { DataSourceOptions } from 'typeorm'

import { SnakeNamingStrategy } from '@/common/strategies/snake-naming.strategy'
import type { Env } from '@/config/env.config'

/**
 * A path pattern relative to `apps/api`, with forward slashes.
 * TypeORM reads these as glob patterns, where `\` (Windows paths) is an escape character.
 *
 * @param pattern The pattern, e.g. the entity files' glob.
 * @returns The absolute pattern.
 */
const fromApi = (pattern: string) => join(__dirname, '..', pattern).replaceAll('\\', '/')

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
    entities: [fromApi('modules/**/*.entity.ts')],
    namingStrategy: new SnakeNamingStrategy(),
    uuidExtension: 'pgcrypto',
    synchronize: env.DATABASE_SYNC,
    extra: { max: 10 },
  }
}
