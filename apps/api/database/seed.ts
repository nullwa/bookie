/**
 * Updates the database of `DATABASE_URL` and fills it with fake data: `bun run db:seed`.
 * Refuses to run in production. Re-running replaces the seeded data and keeps everything else.
 */
import 'reflect-metadata'

import { Logger } from '@nestjs/common'
import { DataSource } from 'typeorm'

import { databaseConfig } from '@/config/database.config'
import { validateEnv } from '@/config/env.config'
import { seedDatabase } from '@/database/seeds/database.seed'

/**
 * Logs the result, or the failure.
 */
const logger = new Logger('Seed')

/**
 * Seeds every table, then closes the connection.
 *
 * @throws Error in production, before touching the database.
 */
async function seed() {
  const env = validateEnv(process.env)
  if (env.APP_ENV === 'production') throw new Error('Refusing to seed a production database.')

  // Not synced on connecting: `seedDatabase` does it, once the seeded data can't get in the way.
  const dataSource = await new DataSource(databaseConfig({ ...env, DATABASE_SYNC: false })).initialize()
  try {
    const { users, businesses, services, password, accounts } = await seedDatabase(dataSource, env.DATABASE_SYNC)
    logger.log(`Created ${users} users, ${businesses} businesses and ${services} services. Sign in with the password "${password}":`)
    for (const account of accounts) logger.log(`  ${account}`)
  } finally {
    await dataSource.destroy()
  }
}

seed().catch((error) => {
  logger.error('Seeding failed', error instanceof Error ? error.stack : error)
  process.exit(1)
})
