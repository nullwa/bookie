import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getStorageToken } from '@nestjs/throttler'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { availabilitySchema, dayOffSchema, openingHoursSchema } from '@bookie/kit'
import type { Availability, OpeningRange, Staff, StaffRole, UserRole } from '@bookie/kit'

import { AppModule } from '@/app.module'
import { UsersService } from '@/modules/users/users.service'

/**
 * The password of every account the tests create.
 */
const PASSWORD = 'correct horse battery'

/**
 * A Monday far enough ahead that none of its times has passed.
 */
const MONDAY = '2030-01-07'

/**
 * Rate-limit storage that never blocks: the tests sign in more often than the limit allows.
 */
const unlimited = { increment: async () => ({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }) }

describe('Availability (e2e)', () => {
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
    return (method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, data?: object) => request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${body.data.accessToken}`).send(data)
  }

  /**
   * Creates a verified account and signs it in.
   *
   * @param role Its role.
   * @param email Its address.
   * @returns `send`, which sends a request as them.
   */
  const createUser = async (role: UserRole, email: string) => {
    const { id } = await app.get(UsersService).create({ email, password: PASSWORD, firstName: 'Ada', lastName: 'Lovelace', role })
    await db.query('update users set email_verified_at = now() where id = $1', [id])
    return signIn(email)
  }

  /**
   * Creates an owner with a business and an hour-long service the owner performs.
   *
   * @param email The owner's address.
   * @param timezone The business's time zone.
   * @returns `send`, which sends a request as the owner, the ids of the business, the service and the
   * owner's place, and shortcuts: `hire`, `open` (sets a week) and `startsOf` (the free times of a date).
   */
  const createBusiness = async (email = 'owner@example.com', timezone = 'Africa/Tunis') => {
    const send = await createUser('owner', email)
    const businessId: number = (await send('post', '/businesses', { name: 'Salon', timezone }).expect(201)).body.data.id
    const { id: serviceId, staffIds } = (await send('post', '/services', { businessId, name: 'Haircut', duration: 60, price: 0 }).expect(201)).body.data as { id: number; staffIds: number[] }
    const hire = async (username: string, role: StaffRole = 'staff') => (await send('post', '/staff', { businessId, username, password: PASSWORD, firstName: 'Grace', lastName: 'Hopper', role }).expect(201)).body.data as Staff
    const open = (hours: OpeningRange[], staffId?: number) => send('put', '/availability/hours', { businessId, staffId, hours }).expect(200)
    const find = async (date: string, query = '') => (await send('get', `/availability?serviceId=${serviceId}&date=${date}${query}`).expect(200)).body.data as Availability
    const startsOf = async (date: string, query = '') => (await find(date, query)).slots.map(({ startsAt }) => startsAt.slice(11, 16))
    return { send, businessId, serviceId, ownerId: staffIds[0]!, hire, open, find, startsOf }
  }

  const range = (weekday: number, opensAt: string, closesAt: string): OpeningRange => ({ weekday, opensAt, closesAt })

  //#endregion

  describe('opening hours', () => {
    it('is closed at first, then replaces the whole week, in order', async () => {
      const { send, businessId, open } = await createBusiness()
      const read = async () => (await send('get', `/availability/hours?businessId=${businessId}`).expect(200)).body.data
      expect(await read()).toEqual({ businessId, staffId: null, inherited: false, hours: [] })

      const set = (await open([range(2, '09:00', '24:00'), range(1, '14:00', '18:00'), range(1, '09:00', '13:00')])).body.data
      expect(openingHoursSchema.strict().safeParse(set).success).toBe(true)
      expect(set.hours).toEqual([range(1, '09:00', '13:00'), range(1, '14:00', '18:00'), range(2, '09:00', '24:00')])
      expect(await read()).toEqual(set)

      await open([range(7, '10:00', '12:00')])
      expect((await read()).hours).toEqual([range(7, '10:00', '12:00')])
    })

    it("gives someone their own week, or the business's", async () => {
      const { send, businessId, hire, open } = await createBusiness()
      const { id } = await hire('grace')
      const read = async () => (await send('get', `/availability/hours?businessId=${businessId}&staffId=${id}`).expect(200)).body.data
      await open([range(1, '09:00', '17:00')])
      expect(await read()).toEqual({ businessId, staffId: id, inherited: true, hours: [range(1, '09:00', '17:00')] })
      await open([range(3, '10:00', '12:00')], id)
      expect(await read()).toEqual({ businessId, staffId: id, inherited: false, hours: [range(3, '10:00', '12:00')] })
      await open([], id)
      expect((await read()).inherited).toBe(true)
    })

    it('rejects impossible and overlapping hours', async () => {
      const { send, businessId, open } = await createBusiness()
      for (const hours of [undefined, [range(0, '09:00', '17:00')], [range(8, '09:00', '17:00')], [range(1, '17:00', '09:00')], [range(1, '09:00', '09:00')], [range(1, '9:00', '17:00')], [range(1, '24:00', '24:00')], [range(1, '09:00', '24:30')], [range(1, '09:00', '13:00'), range(1, '12:00', '18:00')]]) {
        await send('put', '/availability/hours', { businessId, hours }).expect(400)
      }
      await open([range(1, '09:00', '12:00'), range(1, '12:00', '18:00')])
    })
  })

  describe('days off', () => {
    it('adds, lists and deletes them', async () => {
      const { send, businessId, hire } = await createBusiness()
      const { id: staffId } = await hire('grace')
      const theirs = (await send('post', '/availability/days-off', { businessId, staffId, startsOn: '2030-08-01', endsOn: '2030-08-15', reason: 'Holidays' }).expect(201)).body.data
      const closed = (await send('post', '/availability/days-off', { businessId, startsOn: '2030-01-01', endsOn: '2030-01-01' }).expect(201)).body.data
      expect(dayOffSchema.strict().safeParse(theirs).success).toBe(true)
      expect(theirs).toMatchObject({ businessId, staffId, startsOn: '2030-08-01', endsOn: '2030-08-15', reason: 'Holidays' })
      expect(closed).toMatchObject({ staffId: null, reason: null })
      expect((await send('get', `/availability/days-off?businessId=${businessId}`).expect(200)).body.data).toEqual([closed, theirs])

      await send('delete', `/availability/days-off/${closed.id}`).expect(200)
      await send('delete', `/availability/days-off/${closed.id}`).expect(404)
      await send('delete', `/staff/${staffId}`).expect(200)
      expect((await send('get', `/availability/days-off?businessId=${businessId}`).expect(200)).body.data).toEqual([])
    })

    it("keeps hours and days off apart: an hours row can't be deleted as a day off", async () => {
      const { send, open } = await createBusiness()
      await open([range(1, '09:00', '17:00')])
      const [{ id }] = await db.query<{ id: number }[]>('select id from availabilities')
      await send('delete', `/availability/days-off/${id}`).expect(404)
      expect(await db.query("insert into availabilities (type, business_id) select 'day-off', id from businesses").catch((error: Error) => error.message)).toContain('availabilities_type_check')
    })

    it('rejects impossible dates', async () => {
      const { send, businessId } = await createBusiness()
      for (const [startsOn, endsOn] of [['2030-02-30', '2030-03-01'], ['2030-01-02', '2030-01-01'], ['01/01/2030', '2030-01-02'], ['0001-01-01', '2030-01-01'], ['2030-01-01', undefined]]) {
        await send('post', '/availability/days-off', { businessId, startsOn, endsOn }).expect(400)
      }
    })
  })

  describe('rights', () => {
    it('lets managers change schedules, staff read them, and clients neither', async () => {
      const { businessId, hire } = await createBusiness()
      const manager = await signIn((await hire('boss', 'manager')).email)
      const staff = await signIn((await hire('grace')).email)
      const client = await createUser('client', 'client@example.com')
      const week = { businessId, hours: [] }
      const dayOff = { businessId, startsOn: MONDAY, endsOn: MONDAY }

      await manager('put', '/availability/hours', week).expect(200)
      const { id } = (await manager('post', '/availability/days-off', dayOff).expect(201)).body.data
      for (const send of [staff, client]) {
        await send('put', '/availability/hours', week).expect(403)
        await send('post', '/availability/days-off', dayOff).expect(403)
        await send('delete', `/availability/days-off/${id}`).expect(403)
      }
      for (const path of [`/availability/hours?businessId=${businessId}`, `/availability/days-off?businessId=${businessId}`]) {
        await staff('get', path).expect(200)
        await client('get', path).expect(403)
        await request(app.getHttpServer()).get(path).expect(401)
      }
      await manager('delete', `/availability/days-off/${id}`).expect(200)
    })

    it('keeps businesses apart, and their staff', async () => {
      const ada = await createBusiness('ada@example.com')
      const bob = await createBusiness('bob@example.com')
      const { id } = (await ada.send('post', '/availability/days-off', { businessId: ada.businessId, startsOn: MONDAY, endsOn: MONDAY }).expect(201)).body.data
      await bob.send('get', `/availability/hours?businessId=${ada.businessId}`).expect(404)
      await bob.send('get', `/availability/days-off?businessId=${ada.businessId}`).expect(404)
      await bob.send('put', '/availability/hours', { businessId: ada.businessId, hours: [] }).expect(404)
      const [theirs, none] = await Promise.all([id, 2_000_000_000].map((id) => bob.send('delete', `/availability/days-off/${id}`).expect(404)))
      expect(theirs!.body).toEqual(none!.body)

      await bob.send('get', `/availability/hours?businessId=${bob.businessId}&staffId=${ada.ownerId}`).expect(404)
      await bob.send('put', '/availability/hours', { businessId: bob.businessId, staffId: ada.ownerId, hours: [] }).expect(404)
      await bob.send('post', '/availability/days-off', { businessId: bob.businessId, staffId: ada.ownerId, startsOn: MONDAY, endsOn: MONDAY }).expect(404)
    })
  })

  describe('availability', () => {
    it('offers every quarter of an hour that leaves time for the service, around the break', async () => {
      const { serviceId, ownerId, open, find, startsOf } = await createBusiness()
      expect(await startsOf(MONDAY)).toEqual([])
      await open([range(1, '09:00', '10:30'), range(1, '14:00', '15:00'), range(1, '16:00', '16:45')])

      const availability = await find(MONDAY)
      expect(availabilitySchema.strict().safeParse(availability).success).toBe(true)
      expect(availability).toMatchObject({ serviceId, date: MONDAY, timezone: 'Africa/Tunis' })
      expect(availability.slots[0]).toEqual({ startsAt: `${MONDAY}T08:00:00.000Z`, endsAt: `${MONDAY}T09:00:00.000Z`, staffIds: [ownerId] })
      expect(await startsOf(MONDAY)).toEqual(['08:00', '08:15', '08:30', '13:00'])
      expect(await startsOf('2030-01-08')).toEqual([])
      expect(await startsOf('2020-01-06')).toEqual([])
    })

    it('runs a service across ranges that touch, up to midnight', async () => {
      const { open, startsOf } = await createBusiness()
      await open([range(1, '22:30', '23:00'), range(1, '23:00', '24:00')])
      expect(await startsOf(MONDAY)).toEqual(['21:30', '21:45', '22:00'])
    })

    it("counts each person's hours, days off and account", async () => {
      const { send, businessId, serviceId, ownerId, hire, open, find, startsOf } = await createBusiness()
      const { id } = await hire('grace')
      await send('patch', `/services/${serviceId}`, { staffIds: [ownerId, id] }).expect(200)
      await open([range(1, '09:00', '10:00')])
      await open([range(1, '09:00', '10:15')], id)
      const free = async () => (await find(MONDAY)).slots.map(({ staffIds }) => staffIds)
      expect(await free()).toEqual([[ownerId, id], [id]])
      expect(await startsOf(MONDAY, `&staffId=${ownerId}`)).toEqual(['08:00'])

      const away = (await send('post', '/availability/days-off', { businessId, staffId: id, startsOn: '2030-01-01', endsOn: MONDAY }).expect(201)).body.data
      expect(await free()).toEqual([[ownerId]])
      await send('delete', `/availability/days-off/${away.id}`).expect(200)
      await send('post', `/staff/${id}/deactivate`).expect(200)
      expect(await free()).toEqual([[ownerId]])

      await send('post', '/availability/days-off', { businessId, startsOn: MONDAY, endsOn: MONDAY }).expect(201)
      expect(await free()).toEqual([])
      expect(await startsOf('2030-01-14')).toEqual(['08:00'])
    })

    it('stays right the day the clocks change', async () => {
      const { open, startsOf } = await createBusiness('owner@example.com', 'Europe/Paris')
      // 01:00 to 04:00 lasts two hours on 31 March, and four on 27 October.
      await open([range(7, '01:00', '04:00')])
      expect(await startsOf('2030-03-31')).toEqual(['00:00', '00:15', '00:30', '00:45', '01:00'])
      expect(await startsOf('2030-10-27')).toHaveLength(13)
    })

    it('answers clients, but not about hidden or unknown services', async () => {
      const { send, serviceId, hire, open } = await createBusiness()
      const { id } = await hire('grace')
      const client = await createUser('client', 'client@example.com')
      const path = `/availability?serviceId=${serviceId}&date=${MONDAY}`
      await open([range(1, '09:00', '10:00')])
      expect((await client('get', path).expect(200)).body.data.slots).toHaveLength(1)
      await client('get', `${path}&staffId=${id}`).expect(404)
      await client('get', `/availability?serviceId=${serviceId}`).expect(400)
      await client('get', `/availability?serviceId=${serviceId}&date=2030-02-30`).expect(400)
      await request(app.getHttpServer()).get(path).expect(401)

      await send('patch', `/services/${serviceId}`, { isActive: false }).expect(200)
      const hidden = await client('get', path).expect(404)
      expect(hidden.body).toEqual((await client('get', `/availability?serviceId=2000000000&date=${MONDAY}`).expect(404)).body)
      expect((await send('get', path).expect(200)).body.data.slots).toHaveLength(1)
    })
  })
})
