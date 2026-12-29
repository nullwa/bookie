import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getStorageToken } from '@nestjs/throttler'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { serviceSchema } from '@bookie/kit'
import type { Staff, StaffRole } from '@bookie/kit'

import { AppModule } from '@/app.module'
import { UsersService } from '@/modules/users/users.service'

/**
 * The password of every account the tests create.
 */
const PASSWORD = 'correct horse battery'

/**
 * A valid service, without the optional fields.
 */
const HAIRCUT = { name: 'Haircut', duration: 45, price: 25_000 }

/**
 * Rate-limit storage that never blocks: the tests sign in more often than the limit allows.
 */
const unlimited = { increment: async () => ({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }) }

describe('Services (e2e)', () => {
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
    await db.query('truncate table users, login_attempts, resource_types cascade')
  })

  afterAll(async () => {
    await app.close()
  })

  //#region Helpers

  /**
   * Signs an account in.
   *
   * @param email Its address.
   * @returns `send`, which sends a request as them.
   */
  const signIn = async (email: string) => {
    const { body } = await request(app.getHttpServer()).post('/auth/login').send({ email, password: PASSWORD }).expect(200)
    return (method: 'get' | 'post' | 'patch' | 'delete', path: string, data?: object) => request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${body.data.accessToken}`).send(data)
  }

  /**
   * Creates an owner with a business.
   *
   * @param email The owner's address.
   * @returns `send`, which sends a request as them, their place on the staff, a valid service for
   * it, the path that lists its services, and `hire`, which adds someone to the staff.
   */
  const createBusiness = async (email = 'owner@example.com') => {
    const { id } = await app.get(UsersService).create({ email, password: PASSWORD, firstName: 'Ada', lastName: 'Lovelace', role: 'owner' })
    await db.query('update users set email_verified_at = now() where id = $1', [id])
    const send = await signIn(email)
    const business = (await send('post', '/businesses', { name: 'Salon' }).expect(201)).body.data
    const [owner] = (await send('get', `/staff?businessId=${business.id}`).expect(200)).body.data as Staff[]
    const hire = async (username: string, role: StaffRole = 'staff') => (await send('post', '/staff', { businessId: business.id, username, password: PASSWORD, firstName: 'Grace', lastName: 'Hopper', role }).expect(201)).body.data as Staff
    return { send, owner: owner!, haircut: { ...HAIRCUT, businessId: business.id as number }, path: `/services?businessId=${business.id}`, hire }
  }

  //#endregion

  it('creates a service the owner performs, with defaults, and reads it back', async () => {
    const { send, owner, path, haircut } = await createBusiness()
    const service = (await send('post', '/services', { ...haircut, name: ' Haircut ' }).expect(201)).body.data
    expect(serviceSchema.strict().safeParse(service).success).toBe(true)
    expect(service).toMatchObject({ ...HAIRCUT, businessId: owner.businessId, description: null, isActive: true, staffIds: [owner.id] })
    expect((await send('get', `/services/${service.id}`).expect(200)).body.data).toEqual(service)

    await send('post', '/services', { ...haircut, name: 'Beard' }).expect(201)
    expect((await send('get', path).expect(200)).body.data.map(({ name }: { name: string }) => name)).toEqual(['Beard', 'Haircut'])
  })

  it('is performed by everyone hired unless told otherwise, and by the owner only when alone', async () => {
    const { send, haircut, hire } = await createBusiness()
    const team = [await hire('boss', 'manager'), await hire('grace'), await hire('gone')]
    await send('post', `/staff/${team.pop()!.id}/deactivate`).expect(200)
    expect((await send('post', '/services', haircut).expect(201)).body.data.staffIds).toEqual(team.map(({ id }) => id))
  })

  it('takes a resource, with someone to perform it or nobody, for good', async () => {
    const { send, owner, haircut, hire } = await createBusiness()
    const [type] = await db.query<{ id: number; name: string }[]>("insert into resource_types (name) values ('Table') returning id, name")
    const resourceTypeId = type!.id
    const { id, ...service } = (await send('post', '/services', { ...haircut, resourceTypeId }).expect(201)).body.data
    expect(service).toMatchObject({ resourceType: type, needsStaff: false, staffIds: [] })
    await send('post', '/services', { ...haircut, resourceTypeId: 2_000_000_000 }).expect(404)
    for (const change of [{ staffIds: [owner.id] }, { resourceTypeId: null }]) await send('patch', `/services/${id}`, change).expect(400)
    expect((await send('patch', `/services/${id}`, { price: 5 }).expect(200)).body.data).toMatchObject({ resourceType: type, price: 5, staffIds: [] })

    const both = (await send('post', '/services', { ...haircut, resourceTypeId, staffIds: [owner.id] }).expect(201)).body.data
    expect(serviceSchema.strict().safeParse(both).success).toBe(true)
    expect(both).toMatchObject({ resourceType: type, needsStaff: true, staffIds: [owner.id] })
    const staff = await hire('grace')
    expect((await send('patch', `/services/${both.id}`, { staffIds: [staff.id] }).expect(200)).body.data).toMatchObject({ resourceType: type, needsStaff: true, staffIds: [staff.id] })
    // Without anyone left, it still needs someone.
    await send('delete', `/staff/${staff.id}`).expect(200)
    expect((await send('get', `/services/${both.id}`).expect(200)).body.data).toMatchObject({ needsStaff: true, staffIds: [] })
  })

  it('hands a service from the owner to a manager or staff, and back', async () => {
    const { send, owner, haircut, hire } = await createBusiness()
    const manager = await hire('boss', 'manager')
    const staff = await hire('grace')
    const { id } = (await send('post', '/services', haircut).expect(201)).body.data

    for (const staffIds of [[manager.id], [manager.id, staff.id], [owner.id]]) {
      expect((await send('patch', `/services/${id}`, { staffIds }).expect(200)).body.data).toMatchObject({ ...HAIRCUT, staffIds })
      expect((await send('get', `/services/${id}`).expect(200)).body.data.staffIds).toEqual(staffIds)
    }
    expect((await send('post', '/services', { ...haircut, staffIds: [staff.id, staff.id] }).expect(201)).body.data.staffIds).toEqual([staff.id])
  })

  it('changes only the fields sent', async () => {
    const { send, haircut, owner } = await createBusiness()
    const { id } = (await send('post', '/services', { ...haircut, description: 'Wash and cut' }).expect(201)).body.data
    expect((await send('patch', `/services/${id}`, { price: 0, isActive: false }).expect(200)).body.data).toMatchObject({ ...HAIRCUT, price: 0, isActive: false, description: 'Wash and cut', staffIds: [owner.id] })
    await send('patch', `/services/${id}`, { description: null }).expect(200)
    expect((await send('get', `/services/${id}`).expect(200)).body.data).toMatchObject({ price: 0, isActive: false, description: null })
  })

  it("prices services in the business's currency, which can't change once there are some", async () => {
    const { send, owner, path, haircut } = await createBusiness()
    const business = `/businesses/mine/${owner.businessId}`
    expect((await send('get', business).expect(200)).body.data.currency).toBe('TND')
    await send('patch', business, { currency: 'GBP' }).expect(400)
    await send('patch', business, { currency: 'EUR' }).expect(200)

    const service = (await send('post', '/services', { ...haircut, price: 2_500 }).expect(201)).body.data
    expect(service).toMatchObject({ price: 2_500, currency: 'EUR' })
    expect((await send('get', path).expect(200)).body.data).toEqual([service])

    expect((await send('patch', business, { currency: 'TND' }).expect(409)).body.error.code).toBe('CURRENCY_LOCKED')
    expect((await send('patch', business, { name: 'Renamed', currency: 'EUR' }).expect(200)).body.data).toMatchObject({ name: 'Renamed', currency: 'EUR' })
    await send('delete', `/services/${service.id}`).expect(200)
    await send('patch', business, { currency: 'USD' }).expect(200)
  })

  it('rejects invalid and unknown fields', async () => {
    const { send, haircut } = await createBusiness()
    for (const bad of [{}, HAIRCUT, { ...haircut, businessId: 0 }, { ...haircut, businessId: 2_147_483_648 }, { ...haircut, name: ' ' }, { ...haircut, duration: 0 }, { ...haircut, duration: 30.5 }, { ...haircut, duration: 1_441 }, { ...haircut, price: -1 }, { ...haircut, price: 25.5 }, { ...haircut, staffIds: [] }, { ...haircut, ownerId: 1 }]) {
      expect((await send('post', '/services', bad).expect(400)).body.error.code, JSON.stringify(bad)).toBe('VALIDATION_FAILED')
    }
    for (const query of ['', '?businessId=x', `?businessId=${haircut.businessId}&name=Haircut`]) await send('get', `/services${query}`).expect(400)
    const { id } = (await send('post', '/services', haircut).expect(201)).body.data
    await send('patch', `/services/${id}`, { businessId: haircut.businessId }).expect(400)
  })

  it('lets managers create and change services, and staff only see them', async () => {
    const { send, path, haircut, hire } = await createBusiness()
    const manager = await signIn((await hire('boss', 'manager')).email)
    const staff = await signIn((await hire('grace')).email)
    const { id } = (await manager('post', '/services', haircut).expect(201)).body.data
    await manager('patch', `/services/${id}`, { price: 30_000 }).expect(200)
    await manager('delete', `/services/${id}`).expect(403)

    expect((await staff('get', path).expect(200)).body.data).toHaveLength(1)
    await staff('get', `/services/${id}`).expect(200)
    await staff('post', '/services', haircut).expect(403)
    await staff('patch', `/services/${id}`, { price: 1 }).expect(403)
    await staff('delete', `/services/${id}`).expect(403)

    await send('delete', `/services/${id}`).expect(200)
    await send('get', `/services/${id}`).expect(404)
    await request(app.getHttpServer()).get(path).expect(401)
  })

  it('keeps businesses apart: their services, and the people who perform them', async () => {
    const ada = await createBusiness('ada@example.com')
    const bob = await createBusiness('bob@example.com')
    const { id } = (await ada.send('post', '/services', ada.haircut).expect(201)).body.data

    await bob.send('get', ada.path).expect(404)
    await bob.send('post', '/services', ada.haircut).expect(404)
    // Someone else's service answers exactly as an id no service has.
    const [theirs, none] = await Promise.all([id, 2_000_000_000].map((id) => bob.send('get', `/services/${id}`).expect(404)))
    expect(theirs!.body).toEqual(none!.body)
    await bob.send('patch', `/services/${id}`, { price: 1 }).expect(404)
    await bob.send('delete', `/services/${id}`).expect(404)
    await ada.send('post', '/services', { ...ada.haircut, staffIds: [ada.owner.id, bob.owner.id] }).expect(404)
    await ada.send('patch', `/services/${id}`, { price: 1, staffIds: [bob.owner.id] }).expect(404)
    expect((await ada.send('get', ada.path).expect(200)).body.data).toMatchObject([{ ...HAIRCUT, staffIds: [ada.owner.id] }])
  })

  it('takes someone deleted off their services, and goes with the business', async () => {
    const { send, owner, haircut, hire } = await createBusiness()
    const staff = await hire('grace')
    const { id } = (await send('post', '/services', { ...haircut, staffIds: [owner.id, staff.id] }).expect(201)).body.data
    await send('delete', `/staff/${staff.id}`).expect(200)
    expect((await send('get', `/services/${id}`).expect(200)).body.data.staffIds).toEqual([owner.id])

    await send('post', '/auth/delete-account', { password: PASSWORD }).expect(200)
    expect(await db.query('select id from services')).toEqual([])
    expect(await db.query('select * from services_staff')).toEqual([])
  })
})
