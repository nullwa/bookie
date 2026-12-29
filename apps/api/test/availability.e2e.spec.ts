import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getStorageToken } from '@nestjs/throttler'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { availabilitySchema, blockedTimeSchema, openingHoursSchema } from '@bookie/kit'
import type { Availability, BlockedTime, OpeningRange, Staff, StaffRole, UserRole } from '@bookie/kit'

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
   * owner's place, and shortcuts: `hire`, `open` (sets the week),
   * `block`, `find` and `startsOf` (the free times of a date).
   */
  const createBusiness = async (email = 'owner@example.com', timezone = 'Africa/Tunis') => {
    const send = await createUser('owner', email)
    const businessId: number = (await send('post', '/businesses', { name: 'Salon', timezone }).expect(201)).body.data.id
    const { id: serviceId, staffIds } = (await send('post', '/services', { businessId, name: 'Haircut', duration: 60, price: 0 }).expect(201)).body.data as { id: number; staffIds: number[] }
    const hire = async (username: string, role: StaffRole = 'staff') => (await send('post', '/staff', { businessId, username, password: PASSWORD, firstName: 'Grace', lastName: 'Hopper', role }).expect(201)).body.data as Staff
    const open = (hours: OpeningRange[]) => send('put', '/availability/hours', { businessId, hours }).expect(200)
    const block = async (startsAt: string, endsAt: string, staffId?: number) => (await send('post', '/availability/blocked', { businessId, staffId, startsAt, endsAt }).expect(201)).body.data as BlockedTime
    const find = async (date: string, query = '') => (await send('get', `/availability?serviceId=${serviceId}&date=${date}${query}`).expect(200)).body.data as Availability
    const startsOf = async (date: string, query = '') => (await find(date, query)).slots.map(({ startsAt }) => startsAt.slice(11, 16))
    return { send, businessId, serviceId, ownerId: staffIds[0]!, hire, open, block, find, startsOf }
  }

  const range = (weekday: number, opensAt: string, closesAt: string): OpeningRange => ({ weekday, opensAt, closesAt })

  //#endregion

  describe('opening hours', () => {
    it('is closed at first, then replaces the whole week, in order', async () => {
      const { send, businessId, open } = await createBusiness()
      const read = async () => (await send('get', `/availability/hours?businessId=${businessId}`).expect(200)).body.data
      expect(await read()).toEqual({ businessId, hours: [], bookings: [] })

      const set = (await open([range(2, '09:00', '24:00'), range(1, '14:00', '18:00'), range(1, '09:00', '13:00')])).body.data
      expect(openingHoursSchema.strict().safeParse(set).success).toBe(true)
      expect(set.hours).toEqual([range(1, '09:00', '13:00'), range(1, '14:00', '18:00'), range(2, '09:00', '24:00')])
      expect(await read()).toEqual(set)

      await open([range(7, '10:00', '12:00')])
      expect((await read()).hours).toEqual([range(7, '10:00', '12:00')])
    })

    it('rejects impossible and overlapping hours', async () => {
      const { send, businessId, open } = await createBusiness()
      for (const hours of [undefined, [range(0, '09:00', '17:00')], [range(8, '09:00', '17:00')], [range(1, '09:00', '09:00')], [range(1, '18:00', '02:00'), range(2, '01:00', '09:00')], [range(7, '18:00', '02:00'), range(1, '00:00', '01:00')], [range(1, '18:00', '02:00'), range(1, '23:00', '24:00')], [range(1, '9:00', '17:00')], [range(1, '24:00', '24:00')], [range(1, '09:00', '24:30')], [range(1, '09:00', '13:00'), range(1, '12:00', '18:00')]]) {
        await send('put', '/availability/hours', { businessId, hours }).expect(400)
      }
      await send('put', '/availability/hours', { businessId, staffId: 1, hours: [] }).expect(400)
      await open([range(1, '09:00', '12:00'), range(1, '12:00', '18:00')])
    })

    it('can close after midnight', async () => {
      const { open } = await createBusiness()
      const nights = [range(1, '02:00', '09:00'), range(1, '18:00', '02:00'), range(2, '02:00', '03:00'), range(2, '18:00', '24:00'), range(7, '18:00', '02:00')]
      expect((await open(nights)).body.data.hours).toEqual(nights)
      expect((await open([range(5, '18:00', '00:00')])).body.data.hours).toEqual([range(5, '18:00', '24:00')])
    })
  })

  describe('blocked time', () => {
    it('blocks, lists and unblocks times, for everyone or for one person', async () => {
      const { send, businessId, hire, open, block } = await createBusiness()
      await open([range(1, '09:00', '17:00')])
      const { id: staffId } = await hire('grace')
      const theirs = (await send('post', '/availability/blocked', { businessId, staffId, startsAt: '2030-08-05T14:00:00+01:00', endsAt: '2030-08-05T17:00:00+01:00', reason: 'Holidays' }).expect(201)).body.data
      const closed = await block('2030-01-01T00:00:00Z', '2030-01-02T00:00:00Z')
      expect(blockedTimeSchema.strict().safeParse(theirs).success).toBe(true)
      expect(theirs).toMatchObject({ businessId, staffId, startsAt: '2030-08-05T13:00:00.000Z', endsAt: '2030-08-05T16:00:00.000Z', reason: 'Holidays' })
      expect(closed).toMatchObject({ staffId: null, reason: null })
      expect((await send('get', `/availability/blocked?businessId=${businessId}`).expect(200)).body.data).toEqual([closed, theirs])

      await send('delete', `/availability/blocked/${closed.id}`).expect(200)
      await send('delete', `/availability/blocked/${closed.id}`).expect(404)
      await send('delete', `/staff/${staffId}`).expect(200)
      expect((await send('get', `/availability/blocked?businessId=${businessId}`).expect(200)).body.data).toEqual([])
    })

    it('comes back every week, at the same time where the business is', async () => {
      const { send, businessId, ownerId, open, startsOf } = await createBusiness('owner@example.com', 'Europe/Paris')
      await open([1, 2].map((weekday) => range(weekday, '09:00', '12:00')))
      const create = async (body: object, status = 201) => (await send('post', '/availability/blocked', { businessId, weekly: true, ...body }).expect(status)).body.data as BlockedTime
      const meeting = await create({ startsAt: `${MONDAY}T10:00:00+01:00`, endsAt: `${MONDAY}T12:00:00+01:00` })
      expect(meeting).toMatchObject({ weekly: true, staffId: null, bookings: [] })
      await create({ startsAt: '2030-01-08', endsAt: '2030-01-08', staffId: ownerId })

      // The week before, that week, much later, and once the clocks have changed.
      expect(await startsOf('2029-12-31')).toHaveLength(9)
      expect(await Promise.all([MONDAY, '2030-01-14', '2031-01-06', '2030-04-01'].map((date) => startsOf(date)))).toEqual([['08:00'], ['08:00'], ['08:00'], ['07:00']])
      expect(await startsOf('2030-01-01')).toHaveLength(9)
      expect(await Promise.all(['2030-01-08', '2030-07-02'].map((date) => startsOf(date)))).toEqual([[], []])

      await create({ startsAt: MONDAY, endsAt: '2030-01-14' }, 400)
      await create({ startsAt: `${MONDAY}T10:00:00Z`, endsAt: '2030-01-14T10:00:01Z' }, 400)
      await send('delete', `/availability/blocked/${meeting.id}`).expect(200)
      expect(await startsOf('2030-01-14')).toHaveLength(9)
      await create({ startsAt: MONDAY, endsAt: '2030-01-13' })
      expect(await startsOf('2032-03-01')).toEqual([])
    })

    it('gives the bookings already made then, until they are moved or cancelled', async () => {
      const { send, businessId, serviceId, ownerId, hire, open, block } = await createBusiness('owner@example.com', 'UTC')
      const { id: staffId } = await hire('grace')
      await send('patch', `/services/${serviceId}`, { staffIds: [ownerId, staffId] }).expect(200)
      await open([range(1, '09:00', '17:00')])
      const book = async (startsAt: string, who: number) => (await send('post', '/bookings', { serviceId, startsAt, staffId: who }).expect(201)).body.data.id as number
      const [mine, hers, later] = [await book(`${MONDAY}T10:00:00Z`, ownerId), await book(`${MONDAY}T10:00:00Z`, staffId), await book('2030-01-21T10:00:00Z', staffId)]

      const ids = ({ bookings }: BlockedTime) => bookings.map(({ id }) => id)
      const day = await block(MONDAY, MONDAY)
      expect(blockedTimeSchema.strict().safeParse(day).success).toBe(true)
      expect(ids(day)).toEqual([mine, hers])
      expect(ids(await block(`${MONDAY}T11:00:00Z`, `${MONDAY}T12:00:00Z`, staffId))).toEqual([])
      const weekly = (await send('post', '/availability/blocked', { businessId, staffId, startsAt: `${MONDAY}T10:30:00Z`, endsAt: `${MONDAY}T11:00:00Z`, weekly: true }).expect(201)).body.data as BlockedTime
      expect(ids(weekly)).toEqual([hers, later])

      await send('post', `/bookings/${hers}/cancel`).expect(200)
      const listed = (await send('get', `/availability/blocked?businessId=${businessId}`).expect(200)).body.data as BlockedTime[]
      expect(ids(listed.find(({ id }) => id === day.id)!)).toEqual([mine])
      expect(ids(listed.find(({ id }) => id === weekly.id)!)).toEqual([later])
    })

    it('rejects impossible times', async () => {
      const { send, businessId } = await createBusiness()
      for (const [startsAt, endsAt] of [['2030-01-01T10:00:00Z', '2030-01-01T10:00:00Z'], ['2030-01-01T10:00:00Z', '2030-01-01T10:30:00+01:00'], ['2030-01-01T10:00:00', '2030-01-01T11:00:00'], ['2030-01-02', '2030-01-01'], ['2030-02-30', '2030-03-01'], ['2030-01-01', '2030-01-02T00:00:00Z'], ['2030-01-01T10:00:00Z', '2030-01-02'], ['0001-01-01T00:00:00Z', '2030-01-01T00:00:00Z'], ['2030-01-01T10:00:00Z', undefined]]) {
        await send('post', '/availability/blocked', { businessId, startsAt, endsAt }).expect(400)
      }
    })

    it('blocks whole days, midnight to midnight where the business is', async () => {
      const { ownerId, open, block, startsOf } = await createBusiness('owner@example.com', 'Europe/Paris')
      await open([1, 2, 3].map((weekday) => range(weekday, '09:00', '10:00')))
      expect(await block(MONDAY, MONDAY)).toMatchObject({ staffId: null, startsAt: '2030-01-06T23:00:00.000Z', endsAt: '2030-01-07T23:00:00.000Z' })
      expect(await block('2030-01-08', '2030-01-08', ownerId)).toMatchObject({ staffId: ownerId, startsAt: '2030-01-07T23:00:00.000Z', endsAt: '2030-01-08T23:00:00.000Z' })
      expect(await Promise.all([MONDAY, '2030-01-08', '2030-01-09'].map((date) => startsOf(date)))).toEqual([[], [], ['08:00']])

      // The clocks go forward on 31 March: that day lasts 23 hours.
      expect(await block('2030-03-31', '2030-03-31')).toMatchObject({ startsAt: '2030-03-30T23:00:00.000Z', endsAt: '2030-03-31T22:00:00.000Z' })
    })

    it("keeps one person's time within the opening hours, but not the whole business's", async () => {
      const { send, businessId, ownerId: staffId, open, block } = await createBusiness()
      const refuse = async (startsAt: string, endsAt: string) => {
        const { body } = await send('post', '/availability/blocked', { businessId, staffId, startsAt, endsAt }).expect(400)
        expect(body.error.code, startsAt).toBe('VALIDATION_FAILED')
      }
      const at = (time: string, date = MONDAY) => `${date}T${time}:00+01:00`
      await refuse(at('10:00'), at('11:00'))
      await refuse(MONDAY, MONDAY)
      await open([range(1, '09:00', '13:00'), range(1, '14:00', '18:00'), range(2, '09:00', '13:00')])

      // The whole morning, over the break, to closing time, and the same hour said in UTC.
      for (const [from, to] of [['09:00', '13:00'], ['12:00', '15:00'], ['17:00', '18:00']]) await block(at(from!), at(to!), staffId)
      await block(`${MONDAY}T08:00:00Z`, `${MONDAY}T09:00:00Z`, staffId)
      // Before opening, past closing, in or up to the break, a closed day, and from one day to the next.
      for (const [from, to] of [['08:59', '10:00'], ['17:00', '18:01'], ['13:15', '13:45'], ['12:00', '13:30'], ['13:00', '15:00'], ['18:00', '19:00']]) await refuse(at(from!), at(to!))
      await refuse(at('10:00', '2030-01-09'), at('11:00', '2030-01-09'))
      await refuse(at('17:00'), at('10:00', '2030-01-08'))

      // Whole days need one the business opens on: Wednesday to Sunday has none, up to Monday has.
      await refuse('2030-01-09', '2030-01-13')
      await block('2030-01-09', '2030-01-14', staffId)
      await block('2030-01-09', '2030-02-28', staffId)

      await block(at('02:00', '2030-01-09'), at('20:00', '2030-01-10'))
      await block('2030-01-13', '2030-01-13')
    })

    it("keeps one person's time within a night, or the day after it", async () => {
      const { send, businessId, ownerId: staffId, open, block } = await createBusiness()
      await open([range(1, '18:00', '02:00')])
      const refuse = (startsAt: string, endsAt: string) => send('post', '/availability/blocked', { businessId, staffId, startsAt, endsAt }).expect(400)
      const night = (time: string) => `${time < '12' ? '2030-01-08' : MONDAY}T${time}:00+01:00`
      for (const [from, to] of [['18:00', '02:00'], ['23:00', '01:00'], ['01:00', '02:00']]) await block(night(from!), night(to!), staffId)
      for (const [from, to] of [['17:00', '01:00'], ['23:00', '02:01'], ['02:00', '03:00']]) await refuse(night(from!), night(to!))
      // Tuesday is open until 02:00, Wednesday isn't at all.
      await block('2030-01-08', '2030-01-08', staffId)
      await refuse('2030-01-09', '2030-01-09')
    })

    it('blocks nothing in the past, for everyone or for one person', async () => {
      const { send, businessId, ownerId, open, block } = await createBusiness('owner@example.com', 'UTC')
      await open([1, 2, 3, 4, 5, 6, 7].map((weekday) => range(weekday, '00:00', '24:00')))
      const later = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()
      const day = (days: number) => later(days * 24 * 60).slice(0, 10)
      for (const staffId of [undefined, ownerId]) {
        for (const [startsAt, endsAt] of [[later(-120), later(-60)], [later(-5), later(60)], [day(-1), day(-1)], [day(-1), day(1)]]) {
          const { body } = await send('post', '/availability/blocked', { businessId, staffId, startsAt, endsAt }).expect(400)
          expect(body.error.message).toBe("You can't block a time in the past.")
        }
        await block(day(0), day(0), staffId)
      }
      await block(later(0), later(60))
    })

    it('keeps the two kinds of rows apart, in the database too', async () => {
      const { send, ownerId, open } = await createBusiness()
      await open([range(1, '09:00', '17:00')])
      const [{ id }] = await db.query<{ id: number }[]>('select id from availabilities')
      await send('delete', `/availability/blocked/${id}`).expect(404)
      const failure = (sql: string, values: unknown[] = []) => db.query(sql, values).then(() => '', (error: Error) => error.message)
      expect(await failure("insert into availabilities (type, business_id) select 'blocked', id from businesses")).toContain('availabilities_type_check')
      expect(await failure('update availabilities set staff_id = $1', [ownerId])).toContain('availabilities_type_check')
      expect(await failure("insert into availabilities (type, business_id, starts_at, ends_at) values ('blocked', 2000000000, now(), now() + interval '1 hour')")).toContain('foreign key')
    })

    it('goes with the business', async () => {
      const { send, open, block } = await createBusiness()
      await open([range(1, '09:00', '17:00')])
      await block('2030-01-01T00:00:00Z', '2030-01-02T00:00:00Z')
      await send('post', '/auth/delete-account', { password: PASSWORD }).expect(200)
      expect(await db.query('select id from availabilities')).toEqual([])
    })
  })

  describe('rights', () => {
    it('lets managers change the calendar, staff only their own time, and clients nothing', async () => {
      const { send: owner, businessId, ownerId, hire } = await createBusiness()
      const boss = await hire('boss', 'manager')
      const grace = await hire('grace')
      const [manager, staff] = [await signIn(boss.email), await signIn(grace.email)]
      const client = await createUser('client', 'client@example.com')
      const week = { businessId, hours: [range(1, '09:00', '17:00')] }
      const time = { businessId, startsAt: `${MONDAY}T10:00:00Z`, endsAt: `${MONDAY}T11:00:00Z` }

      await manager('put', '/availability/hours', week).expect(200)
      await staff('put', '/availability/hours', week).expect(403)
      const everyones = (await manager('post', '/availability/blocked', time).expect(201)).body.data
      const owners = (await manager('post', '/availability/blocked', { ...time, staffId: ownerId }).expect(201)).body.data
      for (const staffId of [undefined, ownerId, boss.id]) await staff('post', '/availability/blocked', { ...time, staffId }).expect(403)
      for (const { id } of [everyones, owners]) await staff('delete', `/availability/blocked/${id}`).expect(403)

      const own = (await staff('post', '/availability/blocked', { ...time, staffId: grace.id }).expect(201)).body.data
      await staff('delete', `/availability/blocked/${own.id}`).expect(200)
      const other = (await staff('post', '/availability/blocked', { ...time, staffId: grace.id }).expect(201)).body.data
      await owner('delete', `/availability/blocked/${other.id}`).expect(200)

      await client('put', '/availability/hours', week).expect(403)
      await client('post', '/availability/blocked', time).expect(403)
      await client('delete', `/availability/blocked/${owners.id}`).expect(403)
      for (const path of [`/availability/hours?businessId=${businessId}`, `/availability/blocked?businessId=${businessId}`]) {
        await staff('get', path).expect(200)
        await client('get', path).expect(403)
        await request(app.getHttpServer()).get(path).expect(401)
      }
    })

    it('keeps businesses apart, and their staff', async () => {
      const ada = await createBusiness('ada@example.com')
      const bob = await createBusiness('bob@example.com')
      const [startsAt, endsAt] = [`${MONDAY}T10:00:00Z`, `${MONDAY}T11:00:00Z`]
      const { id } = await ada.block(startsAt, endsAt)
      await bob.send('get', `/availability/hours?businessId=${ada.businessId}`).expect(404)
      await bob.send('get', `/availability/blocked?businessId=${ada.businessId}`).expect(404)
      await bob.send('put', '/availability/hours', { businessId: ada.businessId, hours: [] }).expect(404)
      await bob.send('post', '/availability/blocked', { businessId: ada.businessId, startsAt, endsAt }).expect(404)
      await bob.send('post', '/availability/blocked', { businessId: bob.businessId, staffId: ada.ownerId, startsAt, endsAt }).expect(404)
      const [theirs, none] = await Promise.all([id, 2_000_000_000].map((id) => bob.send('delete', `/availability/blocked/${id}`).expect(404)))
      expect(theirs!.body).toEqual(none!.body)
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
      // And over it, when the next day opens at once.
      await open([range(1, '23:00', '24:00'), range(2, '00:00', '01:00')])
      expect(await startsOf(MONDAY)).toEqual(['22:00', '22:15', '22:30', '22:45'])
      expect(await startsOf('2030-01-08')).toEqual(['23:00'])
    })

    it('gives the times of a night on the date they start', async () => {
      const { open, block, startsOf } = await createBusiness('owner@example.com', 'UTC')
      await open([range(7, '22:30', '01:15')])
      expect(await startsOf('2030-01-06')).toEqual(['22:30', '22:45', '23:00', '23:15', '23:30', '23:45'])
      expect(await startsOf(MONDAY)).toEqual(['00:00', '00:15'])
      expect(await startsOf('2030-01-05')).toEqual([])
      await block(`${MONDAY}T00:15:00Z`, `${MONDAY}T00:30:00Z`)
      expect(await startsOf('2030-01-06')).toEqual(['22:30', '22:45', '23:00', '23:15'])
      expect(await startsOf(MONDAY)).toEqual([])
    })

    it('leaves out the times blocked for everyone, and the people whose time is blocked', async () => {
      const { send, serviceId, ownerId, hire, open, block, find, startsOf } = await createBusiness()
      const { id } = await hire('grace')
      await send('patch', `/services/${serviceId}`, { staffIds: [id, ownerId] }).expect(200)
      await open([range(1, '09:00', '12:00')])
      const free = async () => Object.fromEntries((await find(MONDAY)).slots.map(({ startsAt, staffIds }) => [startsAt.slice(11, 16), staffIds]))
      const both = [ownerId, id]
      const allDay = { '08:00': both, '08:15': both, '08:30': both, '08:45': both, '09:00': both, '09:15': both, '09:30': both, '09:45': both, '10:00': both }
      expect(await free()).toEqual(allDay)

      // 09:30 to 10:00 UTC: an hour-long service can end when it starts, and start when it ends.
      const hers = await block(`${MONDAY}T09:30:00Z`, `${MONDAY}T10:00:00Z`, id)
      const alone = [ownerId]
      expect(await free()).toEqual({ ...allDay, '08:45': alone, '09:00': alone, '09:15': alone, '09:30': alone, '09:45': alone })
      expect(await startsOf(MONDAY, `&staffId=${id}`)).toEqual(['08:00', '08:15', '08:30', '10:00'])

      const everyones = await block('2030-01-01T00:00:00Z', `${MONDAY}T09:00:00Z`)
      expect(await free()).toEqual({ '09:00': alone, '09:15': alone, '09:30': alone, '09:45': alone, '10:00': both })
      for (const { id } of [hers, everyones]) await send('delete', `/availability/blocked/${id}`).expect(200)
      expect(await free()).toEqual(allDay)

      await send('post', `/staff/${id}/deactivate`).expect(200)
      expect(await startsOf(MONDAY, `&staffId=${id}`)).toEqual([])
      expect((await find(MONDAY)).slots.every(({ staffIds }) => staffIds.length === 1)).toBe(true)
    })

    it('stays right the day the clocks change', async () => {
      const { open, startsOf } = await createBusiness('owner@example.com', 'Europe/Paris')
      // 01:00 to 04:00 lasts two hours on 31 March, and four on 27 October.
      await open([range(7, '01:00', '04:00')])
      expect(await startsOf('2030-03-31')).toEqual(['00:00', '00:15', '00:30', '00:45', '01:00'])
      expect(await startsOf('2030-10-27')).toHaveLength(13)
    })

    it('answers clients and visitors, but not about hidden or unknown services', async () => {
      const { send, serviceId, hire, open } = await createBusiness()
      const { id } = await hire('grace')
      const client = await createUser('client', 'client@example.com')
      const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
      const path = `/availability?serviceId=${serviceId}&date=${inDays(20)}`
      await open([1, 2, 3, 4, 5, 6, 7].map((weekday) => range(weekday, '09:00', '10:00')))
      // Too far ahead for anyone but the business.
      const far = `/availability?serviceId=${serviceId}&date=${inDays(92)}`
      expect((await client('get', far).expect(200)).body.data.slots).toEqual([])
      expect((await send('get', far).expect(200)).body.data.slots).toHaveLength(1)
      expect((await client('get', path).expect(200)).body.data.slots).toHaveLength(1)
      await client('get', `${path}&staffId=${id}`).expect(404)
      await client('get', `/availability?serviceId=${serviceId}`).expect(400)
      await client('get', `/availability?serviceId=${serviceId}&date=2030-02-30`).expect(400)
      const visit = () => request(app.getHttpServer()).get(path)
      expect((await visit().expect(200)).body).toEqual((await client('get', path)).body)
      await visit().set('Authorization', 'Bearer nonsense').expect(401)

      await send('patch', `/services/${serviceId}`, { isActive: false }).expect(200)
      const hidden = await client('get', path).expect(404)
      expect((await visit().expect(404)).body).toEqual(hidden.body)
      expect(hidden.body).toEqual((await client('get', `/availability?serviceId=2000000000&date=${MONDAY}`).expect(404)).body)
      expect((await send('get', path).expect(200)).body.data.slots).toHaveLength(1)
    })
  })
})
