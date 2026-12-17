import { join } from 'node:path'

import type { DataSourceOptions } from 'typeorm'

import { SnakeNamingStrategy } from '@/common/strategies/snake-naming.strategy'
import type { Env } from '@/config/env.config'

// Forward slashes: TypeORM reads these as glob patterns, where `\` (Windows paths) is an escape character.
const fromApi = (pattern: string) => join(__dirname, '..', pattern).replaceAll('\\', '/')

/**
 * The TypeORM settings, built from the validated env (see env.config.ts). Shared by the app
 * (DatabaseModule) and the test setup, so they agree on entities and naming.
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
