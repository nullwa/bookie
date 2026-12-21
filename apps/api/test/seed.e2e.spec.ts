import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { ROLE_ABILITIES, seedResponseSchema } from '@bookie/kit'

import { AppModule } from '@/app.module'
import { createAdmin } from '@/database/seeds/admin.seed'
import { SEED_COUNTS, SEED_EMAIL_DOMAIN, SEED_PASSWORD, seedUsers } from '@/database/seeds/users.seed'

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
    const rows: { role: string; count: number }[] = await db.query('select role, count(*)::int as count from users group by role')
    return Object.fromEntries(rows.map(({ role, count }) => [role, count]))
  }

  it('creates the accounts of every role, each with its abilities', async () => {
    const total = Object.values(SEED_COUNTS).reduce((sum, count) => sum + count, 0)
    expect(await seedUsers(db)).toBe(total)
    expect(await countByRole()).toEqual(SEED_COUNTS)

    const owner: { abilities: string[] }[] = await db.query('select abilities from users where email = $1', [`owner@${SEED_EMAIL_DOMAIN}`])
    expect(owner[0]!.abilities).toEqual([...ROLE_ABILITIES.owner])
  })

  it('replaces the seeded accounts and keeps the others', async () => {
    await db.query("insert into users (email, first_name, last_name) values ('mine@example.com', 'Real', 'User')")
    await seedUsers(db)
    await seedUsers(db)

    expect(await countByRole()).toEqual({ ...SEED_COUNTS, client: SEED_COUNTS.client + 1 })
    const mine: unknown[] = await db.query("select id from users where email = 'mine@example.com'")
    expect(mine).toHaveLength(1)
  })

  it('seeds from POST /dev/seed, without a token (the button in the docs)', async () => {
    const res = await request(app.getHttpServer()).post('/dev/seed').expect(200)
    const total = Object.values(SEED_COUNTS).reduce((sum, count) => sum + count, 0)

    expect(seedResponseSchema.safeParse(res.body.data).success).toBe(true)
    expect(res.body.data).toEqual({ users: total, password: SEED_PASSWORD, accounts: Object.keys(SEED_COUNTS).map((role) => `${role}@${SEED_EMAIL_DOMAIN}`) })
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
    await seedUsers(db)
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: `client@${SEED_EMAIL_DOMAIN}`, password: SEED_PASSWORD })
      .expect(200)
    expect(res.body.data.user).toMatchObject({ email: `client@${SEED_EMAIL_DOMAIN}`, role: 'client' })
  })
})
