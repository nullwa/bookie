import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { CURRENCIES, ROLE_ABILITIES, seedResponseSchema } from '@bookie/kit'

import { AppModule } from '@/app.module'
import { createAdmin } from '@/database/seeds/admin.seed'
import { SEED_BUSINESSES } from '@/database/seeds/businesses.seed'
import { seedDatabase } from '@/database/seeds/database.seed'
import { SEED_RESOURCE_TYPES, SEED_ROOMS, SEED_TABLES } from '@/database/seeds/resources.seed'
import { SEED_SERVICES } from '@/database/seeds/services.seed'
import { SEED_ACCOUNTS, SEED_COUNTS, SEED_EMAIL_DOMAIN, SEED_ENTERPRISE_EMAIL, SEED_PASSWORD } from '@/database/seeds/users.seed'

/**
 * How many services are seeded: the restaurant has a single one, and the spa one more, its massage.
 */
const SERVICE_COUNT = (SEED_BUSINESSES.length - 1) * SEED_SERVICES.length + 2

describe('Seed (e2e)', () => {
  let app: INestApplication<App>
  let db: DataSource

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication({ logger: false })
    await app.init()
    db = app.get(DataSource)
  })

  beforeEach(async () => {
    await db.query('truncate table users cascade')
  })

  afterAll(async () => {
    await app.close()
  })

  const countByRole = async () => {
    const rows: { role: string; count: number }[] = await db.query('select role, count(*)::int as count from users where email is not null group by role')
    return Object.fromEntries(rows.map(({ role, count }) => [role, count]))
  }

  it('creates the accounts of every role, each with its abilities', async () => {
    await seedDatabase(db, false)
    expect(await countByRole()).toEqual(SEED_COUNTS)

    const owner: { abilities: string[] }[] = await db.query('select abilities from users where email = $1', [`owner@${SEED_EMAIL_DOMAIN}`])
    expect(owner[0]!.abilities).toEqual([...ROLE_ABILITIES.owner])
  })

  it('replaces the seeded accounts and keeps the others', async () => {
    await db.query("insert into users (email, first_name, last_name) values ('mine@example.com', 'Real', 'User')")
    await seedDatabase(db, false)
    await db.query("insert into resource_types (name) values ('Kayak') on conflict do nothing")
    await seedDatabase(db, false)
    expect((await db.query<{ name: string }[]>('select name from resource_types')).map(({ name }) => name).sort()).toEqual([...SEED_RESOURCE_TYPES, 'Kayak'].sort())

    expect(await db.query('select id from users where email is null')).toHaveLength(SEED_BUSINESSES.length)
    expect(await countByRole()).toEqual({ ...SEED_COUNTS, client: SEED_COUNTS.client + 1 })
    const mine: unknown[] = await db.query("select id from users where email = 'mine@example.com'")
    expect(mine).toHaveLength(1)
  })

  it('gives the businesses a team and services, in every currency, and the enterprise owner several', async () => {
    await seedDatabase(db, false)
    const businesses: { id: number; currency: string; email: string }[] = await db.query('select b.id, b.currency, o.email from businesses b join users o on o.id = b.owner_id')
    expect([...new Set(businesses.map(({ currency }) => currency))].sort()).toEqual([...CURRENCIES].sort())
    expect(businesses.filter(({ email }) => email === SEED_ENTERPRISE_EMAIL)).toHaveLength(3)

    for (const { id } of businesses) {
      const roles: { role: string }[] = await db.query('select distinct u.role from staff s join users u on u.id = s.user_id where s.business_id = $1', [id])
      expect(roles.map(({ role }) => role).sort()).toEqual(['manager', 'owner', 'staff'])
    }
    expect(await db.query("select id from businesses where id not in (select business_id from availabilities where type = 'hours' and staff_id is null) or id not in (select business_id from availabilities where type = 'blocked')")).toEqual([])
    expect(await db.query('select id from businesses where id not in (select business_id from bookings join users u on u.id = customer_id where u.email is null)')).toEqual([])
    expect(await db.query('select id from services where (resource_type_id is null or needs_both) <> exists (select 1 from services_staff where service_id = services.id)')).toEqual([])
    expect(await db.query('select distinct resource_id from bookings where resource_id is not null')).toHaveLength(SEED_TABLES.length + SEED_ROOMS)
    expect(await db.query('select distinct resource_id from bookings where resource_id is not null and staff_id is not null')).toHaveLength(SEED_ROOMS)
    expect(await db.query("select id from users where role in ('manager', 'staff') and id not in (select user_id from staff)")).toEqual([])
  })

  it('survives two clicks at once', async () => {
    await Promise.all([seedDatabase(db, false), seedDatabase(db, false)])
    expect(await countByRole()).toEqual(SEED_COUNTS)
  })

  it('updates outdated tables, even with a new required column, and keeps the other accounts', async () => {
    await seedDatabase(db, false)
    await db.query("insert into users (email, first_name, last_name) values ('mine@example.com', 'Real', 'User')")
    await db.query('alter table businesses drop column slug')
    await db.query('drop table bookings, resources, services_staff, services cascade')

    await seedDatabase(db, true)
    expect(await countByRole()).toEqual({ ...SEED_COUNTS, client: SEED_COUNTS.client + 1 })
    expect(await db.query('select id from businesses where slug is null')).toEqual([])
    expect(await db.query('select id from services')).toHaveLength(SERVICE_COUNT)
  })

  it('creates the tables of an empty database', async () => {
    await db.query('drop table bookings, resources, availabilities, services_staff, services, resource_types, staff, businesses, user_sessions, user_tokens, users cascade')
    await seedDatabase(db, true)
    expect(await countByRole()).toEqual(SEED_COUNTS)
  })

  it('leaves nothing to update once the tables are', async () => {
    expect((await db.driver.createSchemaBuilder().log()).upQueries).toEqual([])
  })

  it('seeds from POST /dev/seed, without a token (the button in the docs)', async () => {
    const res = await request(app.getHttpServer()).post('/dev/seed').expect(200)
    const total = Object.values(SEED_COUNTS).reduce((sum, count) => sum + count, 0)

    expect(seedResponseSchema.strict().safeParse(res.body.data).success).toBe(true)
    expect(res.body.data).toEqual({ users: total, businesses: SEED_BUSINESSES.length, services: SERVICE_COUNT, password: SEED_PASSWORD, accounts: SEED_ACCOUNTS })
    expect(await countByRole()).toEqual(SEED_COUNTS)
  })

  it('creates an admin who can sign in right away (db:admin), and never promotes an existing account', async () => {
    const dto = { email: 'root@example.com', password: 'correct horse battery', firstName: 'Root', lastName: 'Admin', role: 'admin' as const }
    await createAdmin(db, dto)

    const res = await request(app.getHttpServer()).post('/auth/login').send({ email: dto.email, password: dto.password }).expect(200)
    expect(res.body.data.user).toMatchObject({ role: 'admin', abilities: [...ROLE_ABILITIES.admin] })
    expect(await createAdmin(db, dto).catch((error: Error) => error.message)).toContain('already exists')
  })

  it('lets you sign in as a seeded account, with the example the docs pre-fill', async () => {
    await seedDatabase(db, false)
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: `client@${SEED_EMAIL_DOMAIN}`, password: SEED_PASSWORD })
      .expect(200)
    expect(res.body.data.user).toMatchObject({ email: `client@${SEED_EMAIL_DOMAIN}`, role: 'client' })
  })
})
