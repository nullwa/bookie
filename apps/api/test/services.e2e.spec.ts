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
    await db.query('truncate table users, login_attempts cascade')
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
   * @returns `send`, which sends a request as them, their place on the staff, the path of the services,
   * and `hire`, which adds someone to the staff.
   */
  const createBusiness = async (email = 'owner@example.com') => {
    const { id } = await app.get(UsersService).create({ email, password: PASSWORD, firstName: 'Ada', lastName: 'Lovelace', role: 'owner' })
    await db.query('update users set email_verified_at = now() where id = $1', [id])
    const send = await signIn(email)
    const business = (await send('post', '/businesses', { name: 'Salon' }).expect(201)).body.data
    const staffPath = `/businesses/${business.id}/staff`
    const [owner] = (await send('get', staffPath).expect(200)).body.data as Staff[]
    const hire = async (username: string, role: StaffRole = 'staff') => (await send('post', staffPath, { username, password: PASSWORD, firstName: 'Grace', lastName: 'Hopper', role }).expect(201)).body.data as Staff
    return { send, owner: owner!, path: `/businesses/${business.id}/services`, staffPath, hire }
  }

  //#endregion

  it('creates a service the owner performs, with defaults, and reads it back', async () => {
    const { send, owner, path } = await createBusiness()
    const service = (await send('post', path, { ...HAIRCUT, name: ' Haircut ' }).expect(201)).body.data
    expect(serviceSchema.strict().safeParse(service).success).toBe(true)
    expect(service).toMatchObject({ ...HAIRCUT, businessId: owner.businessId, description: null, isActive: true, staffIds: [owner.id] })
    expect((await send('get', `${path}/${service.id}`).expect(200)).body.data).toEqual(service)

    await send('post', path, { ...HAIRCUT, name: 'Beard' }).expect(201)
    expect((await send('get', path).expect(200)).body.data.map(({ name }: { name: string }) => name)).toEqual(['Beard', 'Haircut'])
  })

  it('hands a service from the owner to a manager or staff, and back', async () => {
    const { send, owner, path, hire } = await createBusiness()
    const manager = await hire('boss', 'manager')
    const staff = await hire('grace')
    const { id } = (await send('post', path, HAIRCUT).expect(201)).body.data

    for (const staffIds of [[manager.id], [manager.id, staff.id], [owner.id]]) {
      expect((await send('patch', `${path}/${id}`, { staffIds }).expect(200)).body.data).toMatchObject({ ...HAIRCUT, staffIds })
      expect((await send('get', `${path}/${id}`).expect(200)).body.data.staffIds).toEqual(staffIds)
    }
    expect((await send('post', path, { ...HAIRCUT, staffIds: [staff.id, staff.id] }).expect(201)).body.data.staffIds).toEqual([staff.id])
  })

  it('changes only the fields sent', async () => {
    const { send, path, owner } = await createBusiness()
    const { id } = (await send('post', path, { ...HAIRCUT, description: 'Wash and cut' }).expect(201)).body.data
    expect((await send('patch', `${path}/${id}`, { price: 0, isActive: false }).expect(200)).body.data).toMatchObject({ ...HAIRCUT, price: 0, isActive: false, description: 'Wash and cut', staffIds: [owner.id] })
    await send('patch', `${path}/${id}`, { description: null }).expect(200)
    expect((await send('get', `${path}/${id}`).expect(200)).body.data).toMatchObject({ price: 0, isActive: false, description: null })
  })

  it("prices services in the business's currency, which can't change once there are some", async () => {
    const { send, owner, path } = await createBusiness()
    const business = `/businesses/mine/${owner.businessId}`
    expect((await send('get', business).expect(200)).body.data.currency).toBe('TND')
    await send('patch', business, { currency: 'GBP' }).expect(400)
    await send('patch', business, { currency: 'EUR' }).expect(200)

    const service = (await send('post', path, { ...HAIRCUT, price: 2_500 }).expect(201)).body.data
    expect(service).toMatchObject({ price: 2_500, currency: 'EUR' })
    expect((await send('get', path).expect(200)).body.data).toEqual([service])

    expect((await send('patch', business, { currency: 'TND' }).expect(409)).body.error.code).toBe('CURRENCY_LOCKED')
    expect((await send('patch', business, { name: 'Renamed', currency: 'EUR' }).expect(200)).body.data).toMatchObject({ name: 'Renamed', currency: 'EUR' })
    await send('delete', `${path}/${service.id}`).expect(200)
    await send('patch', business, { currency: 'USD' }).expect(200)
  })

  it('rejects invalid and unknown fields', async () => {
    const { send, path } = await createBusiness()
    for (const bad of [{}, { ...HAIRCUT, name: ' ' }, { ...HAIRCUT, duration: 0 }, { ...HAIRCUT, duration: 30.5 }, { ...HAIRCUT, duration: 1_441 }, { ...HAIRCUT, price: -1 }, { ...HAIRCUT, price: 25.5 }, { ...HAIRCUT, staffIds: [] }, { ...HAIRCUT, businessId: 1 }]) {
      expect((await send('post', path, bad).expect(400)).body.error.code, JSON.stringify(bad)).toBe('VALIDATION_FAILED')
    }
  })

  it('lets managers create and change services, and staff only see them', async () => {
    const { send, path, hire } = await createBusiness()
    const manager = await signIn((await hire('boss', 'manager')).email)
    const staff = await signIn((await hire('grace')).email)
    const { id } = (await manager('post', path, HAIRCUT).expect(201)).body.data
    await manager('patch', `${path}/${id}`, { price: 30_000 }).expect(200)
    await manager('delete', `${path}/${id}`).expect(403)

    expect((await staff('get', path).expect(200)).body.data).toHaveLength(1)
    await staff('get', `${path}/${id}`).expect(200)
    await staff('post', path, HAIRCUT).expect(403)
    await staff('patch', `${path}/${id}`, { price: 1 }).expect(403)
    await staff('delete', `${path}/${id}`).expect(403)

    await send('delete', `${path}/${id}`).expect(200)
    await send('get', `${path}/${id}`).expect(404)
    await request(app.getHttpServer()).get(path).expect(401)
  })

  it('keeps businesses apart: their services, and the people who perform them', async () => {
    const ada = await createBusiness('ada@example.com')
    const bob = await createBusiness('bob@example.com')
    const { id } = (await ada.send('post', ada.path, HAIRCUT).expect(201)).body.data

    await bob.send('get', ada.path).expect(404)
    await bob.send('post', ada.path, HAIRCUT).expect(404)
    for (const path of [ada.path, bob.path]) {
      await bob.send('get', `${path}/${id}`).expect(404)
      await bob.send('patch', `${path}/${id}`, { price: 1 }).expect(404)
      await bob.send('delete', `${path}/${id}`).expect(404)
    }
    await ada.send('post', ada.path, { ...HAIRCUT, staffIds: [ada.owner.id, bob.owner.id] }).expect(404)
    await ada.send('patch', `${ada.path}/${id}`, { price: 1, staffIds: [bob.owner.id] }).expect(404)
    expect((await ada.send('get', ada.path).expect(200)).body.data).toMatchObject([{ ...HAIRCUT, staffIds: [ada.owner.id] }])
  })

  it('takes someone deleted off their services, and goes with the business', async () => {
    const { send, owner, path, staffPath, hire } = await createBusiness()
    const staff = await hire('grace')
    const { id } = (await send('post', path, { ...HAIRCUT, staffIds: [owner.id, staff.id] }).expect(201)).body.data
    await send('delete', `${staffPath}/${staff.id}`).expect(200)
    expect((await send('get', `${path}/${id}`).expect(200)).body.data.staffIds).toEqual([owner.id])

    await send('post', '/auth/delete-account', { password: PASSWORD }).expect(200)
    expect(await db.query('select id from services')).toEqual([])
    expect(await db.query('select * from services_staff')).toEqual([])
  })
})
