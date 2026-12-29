import type { DataSource, EntityManager } from 'typeorm'

import type { SeedResponse } from '@bookie/kit'

import { seedBusinesses } from '@/database/seeds/businesses.seed'
import { seedAvailabilities } from '@/database/seeds/availability.seed'
import { seedBookings } from '@/database/seeds/bookings.seed'
import { seedResources } from '@/database/seeds/resources.seed'
import { seedServices } from '@/database/seeds/services.seed'
import { seedStaff } from '@/database/seeds/staff.seed'
import { SEED_ACCOUNTS, SEED_COUNTS, SEED_EMAIL_DOMAIN, SEED_PASSWORD, seedUsers } from '@/database/seeds/users.seed'

//#region Seeders

/**
 * Updates the tables to match the entities, then replaces the seeded data with fresh fake data.
 * Used by `POST /dev/seed` and `bun run db:seed`. Accounts that weren't seeded are kept, with their
 * businesses.
 *
 * The data is replaced in one transaction: if it fails, the previous data is still there. Only a change
 * of the tables deletes the seeded data beforehand, so a new required column doesn't trip on it.
 *
 * @param dataSource The connection to seed through.
 * @param sync Whether to update the tables (`DATABASE_SYNC`). A removed property drops its column.
 * @returns What was created, and how to sign in.
 * @throws QueryFailedError if the tables can't be updated, e.g. a new required column without a default
 * while accounts that weren't seeded have rows there.
 */
export async function seedDatabase(dataSource: DataSource, sync: boolean): Promise<SeedResponse> {
  if (sync && (await dataSource.driver.createSchemaBuilder().log()).upQueries.length) {
    await clearSeeded(dataSource.manager)
    await dataSource.synchronize()
  }

  return dataSource.transaction(async (manager) => {
    // One at a time: two clicks would otherwise create the same accounts.
    await manager.query("SELECT pg_advisory_xact_lock(hashtext('database_seed'))")
    await clearSeeded(manager)

    const { owner, client } = await seedUsers(manager)
    const businesses = await seedBusinesses(manager, owner)
    const staff = await seedStaff(manager, businesses)
    const spa = businesses.find(({ name }) => name === 'Spa Lumière')!
    const services = await seedServices(manager, businesses, staff, spa, await seedResources(manager, businesses, spa))
    await seedAvailabilities(manager, businesses, staff)
    await seedBookings(manager, businesses, staff, services, client)
    const users = Object.values(SEED_COUNTS).reduce((sum, count) => sum + count, 0)
    return { users, businesses: businesses.length, services: services.length, password: SEED_PASSWORD, accounts: SEED_ACCOUNTS }
  })
}

//#endregion

//#region Helpers

/**
 * Deletes the seeded accounts, and with them their businesses, staff, services, calendars and bookings.
 * Placeholders left without any booking go too.
 * In plain SQL, on the few columns it needs: the tables may be older than the entities, or missing.
 *
 * @param manager The transaction, or the default manager.
 */
async function clearSeeded(manager: EntityManager): Promise<void> {
  const seeded = `%@${SEED_EMAIL_DOMAIN}`
  const [tables] = await manager.query<{ users: boolean; staff: boolean; bookings: boolean }[]>("SELECT to_regclass('users') IS NOT NULL AS users, to_regclass('staff') IS NOT NULL AND to_regclass('businesses') IS NOT NULL AS staff, to_regclass('bookings') IS NOT NULL AS bookings")
  // First everyone who works in the seeded businesses, even hired since: their accounts don't go with the owner's.
  if (tables!.users && tables!.staff) await manager.query('DELETE FROM users WHERE id IN (SELECT s.user_id FROM staff s JOIN businesses b ON b.id = s.business_id JOIN users o ON o.id = b.owner_id WHERE o.email LIKE $1)', [seeded])
  if (tables!.users) await manager.query('DELETE FROM users WHERE email LIKE $1', [seeded])
  if (tables!.users && tables!.bookings) await manager.query('DELETE FROM users WHERE email IS NULL AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.customer_id = users.id)')
}

//#endregion
