import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getStorageToken } from '@nestjs/throttler'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { BUSINESSES_PER_PAGE, USER_ROLES, businessPageSchema, businessProfileSchema, businessSchema, businessWithStaffSchema } from '@bookie/kit'
import type { BusinessPage, UserRole } from '@bookie/kit'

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

  describe('browsing, without signing in', () => {
    const visit = (path: string) => request(app.getHttpServer()).get(path)

    /**
     * Finds businesses as a visitor.
     *
     * @param query The query string.
     * @returns The page.
     */
    const find = async (query = '') => (await visit(`/businesses${query}`).expect(200)).body.data as BusinessPage
    const slugs = ({ businesses }: BusinessPage) => businesses.map(({ slug }) => slug)

    it('lists those with something to book, and searches them and their services', async () => {
      const { send } = await signedInAs('owner')
      await db.query("update users set plan = 'enterprise'")
      const add = async (business: object, ...services: object[]) => {
        const { id: businessId } = (await send('post', '/businesses', business).expect(201)).body.data
        for (const service of services) await send('post', '/services', { businessId, duration: 60, price: 0, ...service }).expect(201)
      }
      await add({ name: 'Spa Lumière', address: '1 rue de Paris', phone: '+21671123456' }, { name: 'Hot stones' }, { name: 'Secret', isActive: false })
      await add({ name: 'Barber', description: '100% beards' }, { name: 'Shave' })
      await add({ name: 'Empty' })
      await add({ name: 'Closed' }, { name: 'Gone', isActive: false })

      const all = await find()
      expect(businessPageSchema.strict().safeParse(all).success).toBe(true)
      expect(all).toMatchObject({ page: 1, perPage: BUSINESSES_PER_PAGE, total: 2 })
      expect(slugs(all)).toEqual(['barber', 'spa-lumiere'])
      expect(Object.keys(all.businesses[0]!)).not.toContain('ownerId')
      for (const [search, found] of [['LUMIERE', 'spa-lumiere'], ['lumière', 'spa-lumiere'], ['stones', 'spa-lumiere'], ['paris', 'spa-lumiere'], ['100%', 'barber'], ['%', 'barber']]) expect(slugs(await find(`?search=${encodeURIComponent(search!)}`)), search).toEqual([found!])
      for (const search of ['secret', 'empty', 'gone', '_', "'", '\\', 'صالون']) expect((await find(`?search=${encodeURIComponent(search)}`)).total, search).toBe(0)
      for (const query of ['?page=0', '?page=x', '?search=', '?name=Barber']) await visit(`/businesses${query}`).expect(400)
    })

    it('gives them page by page', async () => {
      const { id } = await signedInAs('owner')
      await db.query("insert into businesses (owner_id, name, slug, timezone) select $1, 'Salon', 'salon-' || n, 'UTC' from generate_series(1, 23) n", [id])
      await db.query("insert into services (business_id, name, duration, price) select id, 'Cut', 60, 0 from businesses")
      const pages = [await find(), await find('?page=2'), await find('?page=3')]
      expect(pages.map(({ businesses, total }) => [businesses.length, total])).toEqual([[20, 23], [3, 23], [0, 23]])
      expect(new Set(pages.flatMap(slugs)).size).toBe(23)
    })

    it("shows a business's page: its week, and who performs what, without anything private", async () => {
      const { send } = await signedInAs('owner')
      const { id: businessId } = (await send('post', '/businesses', { name: 'Salon', timezone: 'UTC' }).expect(201)).body.data
      const hire = async (username: string) => (await send('post', '/staff', { businessId, username, password: PASSWORD, firstName: username, lastName: 'Hopper' }).expect(201)).body.data
      const [grace, alan] = [await hire('grace'), await hire('alan')]
      await send('post', '/services', { businessId, name: 'Haircut', duration: 45, price: 25_000 }).expect(201)
      await send('post', '/services', { businessId, name: 'Hidden', duration: 45, price: 0, isActive: false }).expect(201)
      const [{ id: resourceTypeId }] = await db.query<[{ id: number }]>("insert into resource_types (name) values ('Browsed table') returning id")
      await send('post', '/services', { businessId, name: 'Dinner', duration: 60, price: 0, resourceTypeId }).expect(201)
      await send('post', `/staff/${alan.id}/deactivate`).expect(200)

      const { body } = await visit('/businesses/salon').expect(200)
      expect(businessProfileSchema.strict().safeParse(body.data).success).toBe(true)
      expect(body.data).toMatchObject({ id: businessId, name: 'Salon', hours: [], services: [{ name: 'Dinner', resourceType: { name: 'Browsed table' }, needsStaff: false, staff: [] }, { name: 'Haircut', needsStaff: true, price: 25_000, currency: 'TND', staff: [{ id: grace.id, firstName: 'grace', lastName: 'Hopper', avatarUrl: null }] }] })
      expect(body.data.services).toHaveLength(2)
      expect(JSON.stringify(body)).not.toMatch(/email|ownerId|userId|@/)
      await visit('/businesses/nowhere').expect(404)
      await db.query('delete from businesses')
      await db.query('delete from resource_types where id = $1', [resourceTypeId])
    })

    it("never gives a business the address of the owner's route", async () => {
      const { send } = await signedInAs('owner')
      expect((await send('post', '/businesses', { name: 'Mine' }).expect(201)).body.data.slug).toBe('mine-2')
      await visit('/businesses/mine-2').expect(200)
      await visit('/businesses/mine').expect(401)
    })
  })

  it("goes with its owner's account", async () => {
    const { send } = await signedInAs('owner')
    await send('post', '/businesses', { name: 'Salon' }).expect(201)
    await send('post', '/auth/delete-account', { password: PASSWORD }).expect(200)
    expect(await db.query('select id from businesses')).toEqual([])
  })
})
