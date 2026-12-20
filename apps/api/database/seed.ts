/**
 * Fills the database of `DATABASE_URL` with fake data: `bun run db:seed`.
 * Refuses to run in production. Re-running replaces the seeded data and keeps everything else.
 */
import 'reflect-metadata'

import { Logger } from '@nestjs/common'
import { DataSource } from 'typeorm'

import { databaseConfig } from '@/config/database.config'
import { validateEnv } from '@/config/env.config'
import { SEED_COUNTS, SEED_EMAIL_DOMAIN, SEED_PASSWORD, seedUsers } from '@/database/seeds/users.seed'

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

  const dataSource = await new DataSource(databaseConfig(env)).initialize()
  try {
    const users = await seedUsers(dataSource)
    logger.log(`Created ${users} users. Sign in as any of them with the password "${SEED_PASSWORD}":`)
    for (const role of Object.keys(SEED_COUNTS)) logger.log(`  ${role}@${SEED_EMAIL_DOMAIN}`)
  } finally {
    await dataSource.destroy()
  }
}

seed().catch((error) => {
  logger.error('Seeding failed', error instanceof Error ? error.stack : error)
  process.exit(1)
})
