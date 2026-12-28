import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getStorageToken } from '@nestjs/throttler'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { USER_ROLES, businessSchema, businessWithStaffSchema } from '@bookie/kit'
import type { UserRole } from '@bookie/kit'

import { AppModule } from '@/app.module'
import { UsersService } from '@/modules/users/users.service'

/**
 * The password of every account the tests create.
 */
const PASSWORD = 'correct horse battery'

/**
 * Rate-limit storage that never blocks: the tests sign in more often than the limit allows.
 */
const unlimited = { increment: async () => ({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }) }

describe('Businesses (e2e)', () => {
  let app: INestApplication<App>
  let db: DataSource

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(getStorageToken())
      .useValue(unlimited)
      .compile()
    app = moduleRef.createNestApplication({ logger: false })
    await app.init()
    db = app.get(DataSource)
  })

  beforeEach(async () => {
    await db.query('truncate table users, login_attempts cascade')
  })

  afterAll(async () => {
    await app.close()
  })

  /**
   * Creates a verified account and signs it in.
   *
   * @param role The account's role.
   * @param email Its address.
   * @returns The user's id, and `send`, which sends a request as them.
   */
  const signedInAs = async (role: UserRole, email = `${role}@example.com`) => {
    const { id } = await app.get(UsersService).create({ email, password: PASSWORD, firstName: 'Ada', lastName: 'Lovelace', role })
    await db.query('update users set email_verified_at = now() where id = $1', [id])
    const { body } = await request(app.getHttpServer()).post('/auth/login').send({ email, password: PASSWORD }).expect(200)
    const send = (method: 'get' | 'post' | 'patch', path: string, data?: object) => request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${body.data.accessToken}`).send(data)
    return { id, send }
  }

  it("creates the owner's business, with defaults, and reads it back", async () => {
    const { id, send } = await signedInAs('owner')
    const created = (await send('post', '/businesses', { name: '  Salon Yasmine ' }).expect(201)).body.data

    expect(businessSchema.strict().safeParse(created).success).toBe(true)
    expect(created).toMatchObject({ ownerId: id, name: 'Salon Yasmine', description: null, phone: null, address: null, timezone: 'Africa/Tunis' })
    expect((await send('get', `/businesses/mine/${created.id}`).expect(200)).body.data).toMatchObject(created)
    expect((await send('get', '/businesses/mine').expect(200)).body.data).toEqual([created])
  })

  it('reads one business with its own staff, the owner first', async () => {
    const ada = await signedInAs('owner', 'ada@example.com')
    const bob = await signedInAs('owner', 'bob@example.com')
    const account = { username: 'grace', password: PASSWORD, firstName: 'Grace', lastName: 'Hopper' }
    const [salon, barber] = await Promise.all([ada, bob].map(async ({ send }) => (await send('post', '/businesses', { name: 'Salon' }).expect(201)).body.data))
    const grace = (await ada.send('post', '/staff', { ...account, businessId: salon.id }).expect(201)).body.data
    await bob.send('post', '/staff', { ...account, businessId: barber.id }).expect(201)

    const business = (await ada.send('get', `/businesses/mine/${salon.id}`).expect(200)).body.data
    expect(businessWithStaffSchema.strict().safeParse(business).success).toBe(true)
    expect(business).toMatchObject({ ...salon, staff: [{ userId: ada.id, role: 'owner' }, grace] })
    expect(business.staff).toHaveLength(2)
    expect(business.staff).toEqual((await ada.send('get', `/staff?businessId=${salon.id}`).expect(200)).body.data)
  })

  it('refuses a second business on the standard plan, even when both are sent at once', async () => {
    const { send } = await signedInAs('owner')
    const answers = await Promise.all([send('post', '/businesses', { name: 'One' }), send('post', '/businesses', { name: 'Two' })])
    expect(answers.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 409])

    const { body } = await send('post', '/businesses', { name: 'Three' }).expect(409)
    expect(body.error.code).toBe('BUSINESS_LIMIT_REACHED')
    expect(await db.query('select id from businesses')).toHaveLength(1)
  })

  it('lets an owner on the enterprise plan have several, and keeps them after a downgrade', async () => {
    const admin = await signedInAs('admin')
    const { id, send } = await signedInAs('owner')
    const first = (await send('post', '/businesses', { name: 'One' }).expect(201)).body.data

    expect((await admin.send('patch', `/users/${id}/plan`, { plan: 'enterprise' }).expect(200)).body.data).toMatchObject({ id, plan: 'enterprise' })
    const second = (await send('post', '/businesses', { name: 'Two' }).expect(201)).body.data
    const third = (await send('post', '/businesses', { name: 'Three' }).expect(201)).body.data
    await send('patch', `/businesses/mine/${second.id}`, { name: 'Second' }).expect(200)
    const names = async () => (await send('get', '/businesses/mine').expect(200)).body.data.map(({ name }: { name: string }) => name)
    expect(await names()).toEqual(['One', 'Second', 'Three'])
    expect([first.ownerId, second.ownerId, third.ownerId]).toEqual([id, id, id])

    await admin.send('patch', `/users/${id}/plan`, { plan: 'standard' }).expect(200)
    expect((await send('post', '/businesses', { name: 'Four' }).expect(409)).body.error.code).toBe('BUSINESS_LIMIT_REACHED')
    expect(await names()).toEqual(['One', 'Second', 'Three'])
  })

  it('lets only an admin change a plan, and only an owner have one changed', async () => {
    const admin = await signedInAs('admin')
    const owner = await signedInAs('owner')
    const client = await signedInAs('client')

    await owner.send('patch', `/users/${owner.id}/plan`, { plan: 'enterprise' }).expect(403)
    await admin.send('patch', `/users/${client.id}/plan`, { plan: 'enterprise' }).expect(404)
    await admin.send('patch', '/users/999999/plan', { plan: 'enterprise' }).expect(404)
    await admin.send('patch', `/users/${owner.id}/plan`, { plan: 'gold' }).expect(400)
    expect(await db.query("select id from users where plan <> 'standard'")).toEqual([])
  })

  it('changes only the fields sent', async () => {
    const { send } = await signedInAs('owner')
    const details = { name: 'Salon', description: 'Hair', phone: '+21671123456', address: 'Tunis', timezone: 'Europe/Paris' }
    const { id } = (await send('post', '/businesses', details).expect(201)).body.data
    const path = `/businesses/mine/${id}`

    expect((await send('patch', path, { name: 'Barber', phone: null }).expect(200)).body.data).toMatchObject({ ...details, name: 'Barber', phone: null })
    expect((await send('patch', path, {}).expect(200)).body.data).toMatchObject({ ...details, name: 'Barber', phone: null })
    expect((await send('get', path).expect(200)).body.data).toMatchObject({ ...details, name: 'Barber', phone: null })
  })

  it('keeps each owner to their own business', async () => {
    const ada = await signedInAs('owner', 'ada@example.com')
    const grace = await signedInAs('owner', 'grace@example.com')
    const { id } = (await ada.send('post', '/businesses', { name: "Ada's" }).expect(201)).body.data

    expect((await grace.send('get', '/businesses/mine').expect(200)).body.data).toEqual([])
    expect((await grace.send('get', `/businesses/mine/${id}`).expect(404)).body.error.code).toBe('NOT_FOUND')
    await grace.send('patch', `/businesses/mine/${id}`, { name: 'Taken' }).expect(404)
    await grace.send('post', '/businesses', { name: "Grace's" }).expect(201)
    expect((await ada.send('get', `/businesses/mine/${id}`).expect(200)).body.data.name).toBe("Ada's")
  })

  it('rejects invalid and unknown fields', async () => {
    const { send } = await signedInAs('owner')
    for (const bad of [{}, { name: ' ' }, { name: 'A', phone: '71 123 456' }, { name: 'A', timezone: 'Mars/Base' }, { name: 'A', timezone: '+01:00' }, { name: 'A', ownerId: 1 }]) {
      const { body } = await send('post', '/businesses', bad).expect(400)
      expect(body.error.code, JSON.stringify(bad)).toBe('VALIDATION_FAILED')
    }
    const { id } = (await send('post', '/businesses', { name: 'A' }).expect(201)).body.data
    await send('patch', `/businesses/mine/${id}`, { ownerId: 1 }).expect(400)
  })

  it('is for owners only', async () => {
    await request(app.getHttpServer()).get('/businesses/mine').expect(401)
    for (const role of USER_ROLES.filter((role) => role !== 'owner')) {
      const { send } = await signedInAs(role)
      await send('post', '/businesses', { name: 'Nope' }).expect(403)
      await send('get', '/businesses/mine').expect(403)
      await send('get', '/businesses/mine/1').expect(403)
      await send('patch', '/businesses/mine/1', { name: 'Nope' }).expect(403)
    }
  })

  it("goes with its owner's account", async () => {
    const { send } = await signedInAs('owner')
    await send('post', '/businesses', { name: 'Salon' }).expect(201)
    await send('post', '/auth/delete-account', { password: PASSWORD }).expect(200)
    expect(await db.query('select id from businesses')).toEqual([])
  })
})
