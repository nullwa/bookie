import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getStorageToken } from '@nestjs/throttler'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { bookingSchema, resourceSchema, resourceTypeSchema } from '@bookie/kit'
import type { Availability, Booking, MailMessage, Resource, Staff, StaffRole, UserRole } from '@bookie/kit'

import { AppModule } from '@/app.module'
import { BookingsTasks } from '@/modules/bookings/bookings.task'
import { MailService } from '@/modules/mail/mail.service'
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
 * A customer without an account.
 */
const WALK_IN = { firstName: 'Walk', lastName: 'In', phone: '+21620123456' }

/**
 * Rate-limit storage that never blocks: the tests sign in more often than the limit allows.
 */
const unlimited = { increment: async () => ({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }) }

/**
 * Stands in for the {@link MailService}: keeps the emails instead of sending them.
 */
const mailbox = {
  sent: [] as MailMessage[],
  async send(mail: MailMessage) {
    this.sent.push(mail)
  },
}

describe('Bookings (e2e)', () => {
  let app: INestApplication<App>
  let db: DataSource

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(getStorageToken())
      .useValue(unlimited)
      .overrideProvider(MailService)
      .useValue(mailbox)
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

  /**
   * How many clients have been created, for their phone numbers.
   */
  let phones = 0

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
   * Creates a verified account and signs it in. A client gets a phone number of their own, to book.
   *
   * @param role Its role.
   * @param email Its address.
   * @returns `send`, which sends a request as them.
   */
  const createUser = async (role: UserRole, email: string) => {
    const { id } = await app.get(UsersService).create({ email, password: PASSWORD, firstName: 'Ada', lastName: 'Lovelace', role, ...(role === 'client' && { phone: `+2165${String(++phones).padStart(7, '0')}` }) })
    await db.query('update users set email_verified_at = now() where id = $1', [id])
    return signIn(email)
  }

  /**
   * Signs up through the API as a client with a phone number, without verifying the address.
   *
   * @param email The address.
   * @param phone The number.
   * @returns `send`, which sends a request as them.
   */
  const signUp = async (email: string, phone: string) => {
    await request(app.getHttpServer()).post('/auth/register').send({ email, password: PASSWORD, firstName: 'Real', lastName: 'Name', phone }).expect(201)
    return signIn(email)
  }

  /**
   * Creates an owner with a business open on Mondays from 09:00 to 12:00 UTC, and an hour-long service the
   * owner performs.
   *
   * @param email The owner's address.
   * @returns `send`, which sends a request as the owner, the ids of the business, the service and the
   * owner's place, and shortcuts: `hire`, `free` (who is free at each time) and `at` (a Monday time).
   */
  const createBusiness = async (email = 'owner@example.com') => {
    const send = await createUser('owner', email)
    const businessId: number = (await send('post', '/businesses', { name: 'Salon', timezone: 'UTC' }).expect(201)).body.data.id
    const { id: serviceId, staffIds } = (await send('post', '/services', { businessId, name: 'Haircut', duration: 60, price: 0 }).expect(201)).body.data as { id: number; staffIds: number[] }
    await send('put', '/availability/hours', { businessId, hours: [{ weekday: 1, opensAt: '09:00', closesAt: '12:00' }] }).expect(200)
    const hire = async (username: string, role: StaffRole = 'staff') => (await send('post', '/staff', { businessId, username, password: PASSWORD, firstName: 'Grace', lastName: 'Hopper', role }).expect(201)).body.data as Staff
    const free = async (service = serviceId) => {
      const { slots } = (await send('get', `/availability?serviceId=${service}&date=${MONDAY}`).expect(200)).body.data as Availability
      return Object.fromEntries(slots.map(({ startsAt, staffIds }) => [startsAt.slice(11, 16), staffIds]))
    }
    return { send, businessId, serviceId, ownerId: staffIds[0]!, hire, free }
  }

  const at = (time: string) => `${MONDAY}T${time}:00.000Z`

  //#endregion

  describe('booking', () => {
    it('books a free time for the signed-in client, pending for an hour, and takes it', async () => {
      const { send, businessId, serviceId, ownerId, free } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      const booking = (await client('post', '/bookings', { serviceId, startsAt: '2030-01-07T11:00:00+01:00' }).expect(201)).body.data as Booking
      expect(bookingSchema.strict().safeParse(booking).success).toBe(true)
      expect(booking).toMatchObject({ status: 'pending', startsAt: at('10:00'), endsAt: at('11:00'), business: { id: businessId, name: 'Salon' }, service: { id: serviceId }, staff: { id: ownerId }, customer: { firstName: 'Ada', phone: expect.any(String) } })
      expect(Math.abs(Date.parse(booking.confirmsAt) - Date.now() - 3_600_000)).toBeLessThan(10_000)

      expect(Object.keys(await free())).toEqual(['09:00', '11:00'])
      for (const startsAt of ['10:00', '09:30', '10:45']) expect((await client('post', '/bookings', { serviceId, startsAt: at(startsAt) }).expect(409)).body.error.code).toBe('SLOT_TAKEN')
      await client('post', '/bookings', { serviceId, startsAt: at('11:00') }).expect(201)

      for (const list of [await client('get', '/bookings').expect(200), await send('get', `/bookings?businessId=${businessId}`).expect(200)]) {
        expect(list.body.data.map(({ startsAt }: Booking) => startsAt)).toEqual([at('10:00'), at('11:00')])
      }
      expect((await send('get', '/bookings').expect(200)).body.data).toEqual([])
    })

    it('needs a signed-in user, for every route', async () => {
      const { send, serviceId } = await createBusiness()
      const { id } = (await send('post', '/bookings', { serviceId, startsAt: at('09:00') }).expect(201)).body.data
      const visitor = request(app.getHttpServer())
      for (const customer of [undefined, WALK_IN]) await visitor.post('/bookings').send({ serviceId, startsAt: at('10:00'), customer }).expect(401)
      await visitor.get('/bookings').expect(401)
      await visitor.patch(`/bookings/${id}`).send({ startsAt: at('10:00') }).expect(401)
      for (const action of ['confirm', 'cancel']) await visitor.post(`/bookings/${id}/${action}`).expect(401)
      expect(await db.query('select id from bookings where cancelled_at is null')).toEqual([{ id }])
    })

    it('needs the phone number of a customer, but not of the people of the business', async () => {
      const { send, serviceId } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      await client('patch', '/users/me', { phone: null }).expect(200)
      const other = await createUser('owner', 'other@example.com')
      const body = { serviceId, startsAt: at('10:00') }
      for (const customer of [client, other]) expect((await customer('post', '/bookings', body).expect(409)).body.error.code).toBe('PHONE_REQUIRED')
      await client('patch', '/users/me', { phone: '+21620999999' }).expect(200)
      expect((await client('post', '/bookings', body).expect(201)).body.data.customer.phone).toBe('+21620999999')
      await send('post', '/bookings', { serviceId, startsAt: at('11:00') }).expect(201)
    })

    it('refuses times in the past, closed, blocked, or between two quarters', async () => {
      const { send, businessId, serviceId } = await createBusiness()
      await send('post', '/availability/blocked', { businessId, startsAt: at('09:00'), endsAt: at('10:00') }).expect(201)
      for (const startsAt of ['2020-01-06T10:00:00Z', at('08:00'), at('11:15'), at('09:30'), at('10:05'), '2030-01-08T10:00:00Z']) {
        expect((await send('post', '/bookings', { serviceId, startsAt }).expect(409)).body.error.code, startsAt).toBe('SLOT_TAKEN')
      }
      await send('post', '/bookings', { serviceId, startsAt: '2030-01-07' }).expect(400)
    })

    it('confirms itself after an hour, or when it starts', async () => {
      const { serviceId } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      const { id } = (await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data
      await db.query("update bookings set confirms_at = confirms_at - interval '1 hour' where id = $1", [id])
      expect((await client('get', '/bookings').expect(200)).body.data[0].status).toBe('confirmed')
    })

    it('keeps the time of someone free, and gives a time to one of several who ask at once', async () => {
      const { send, serviceId, ownerId, hire, free } = await createBusiness()
      const { id } = await hire('grace')
      await send('patch', `/services/${serviceId}`, { staffIds: [ownerId, id] }).expect(200)
      const answers = await Promise.all(Array.from({ length: 15 }, () => send('post', '/bookings', { serviceId, startsAt: at('10:00') })))
      expect(answers.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 201, ...Array(13).fill(409)])
      expect(answers.filter(({ status }) => status === 201).map(({ body }) => body.data.staff)).toEqual([null, null])
      expect((await free())['10:00']).toBeUndefined()

      await send('post', '/bookings', { serviceId, startsAt: at('09:00'), staffId: id }).expect(201)
      expect((await free())['09:00']).toEqual([ownerId])
      await send('post', '/bookings', { serviceId, startsAt: at('09:00'), staffId: id }).expect(409)
      await send('post', '/bookings', { serviceId, startsAt: at('09:00'), staffId: 2_000_000_000 }).expect(404)
    })

    it('has the database refuse overlapping bookings of one person, unless cancelled', async () => {
      const { send, serviceId } = await createBusiness()
      const { id } = (await send('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data
      const copy = () => db.query("insert into bookings (business_id, service_id, staff_id, customer_id, starts_at, ends_at, confirms_at) select business_id, service_id, staff_id, customer_id, starts_at + interval '30 minutes', ends_at + interval '30 minutes', confirms_at from bookings where id = $1", [id]).then(() => '', (error: Error) => error.message)
      expect(await copy()).toContain('bookings_staff_no_overlap')
      await send('post', `/bookings/${id}/cancel`).expect(200)
      expect(await copy()).toBe('')
    })

    it("counts an owner's bookings in all of their businesses", async () => {
      const { send, serviceId, free } = await createBusiness()
      await db.query("update users set plan = 'enterprise'")
      const businessId = (await send('post', '/businesses', { name: 'Second', timezone: 'UTC' }).expect(201)).body.data.id
      const second = (await send('post', '/services', { businessId, name: 'Massage', duration: 60, price: 0 }).expect(201)).body.data.id
      await send('put', '/availability/hours', { businessId, hours: [{ weekday: 1, opensAt: '09:00', closesAt: '12:00' }] }).expect(200)
      await send('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)
      expect(Object.keys(await free(second))).toEqual(['09:00', '11:00'])
      await send('post', '/bookings', { serviceId: second, startsAt: at('10:00') }).expect(409)
    })
  })

  describe('changes', () => {
    it('lets the business confirm, and both sides move and cancel', async () => {
      const { send, serviceId, ownerId, hire, free } = await createBusiness()
      const { id: staffId } = await hire('grace')
      await send('patch', `/services/${serviceId}`, { staffIds: [ownerId, staffId] }).expect(200)
      const client = await createUser('client', 'client@example.com')
      const { id } = (await client('post', '/bookings', { serviceId, startsAt: at('10:00'), staffId: ownerId }).expect(201)).body.data
      const path = `/bookings/${id}`

      await client('post', `${path}/confirm`).expect(403)
      for (let time = 0; time < 2; time++) expect((await send('post', `${path}/confirm`).expect(200)).body.data.status).toBe('confirmed')

      // Over its own time, which counts as free; moved by the client, it waits again.
      expect((await client('patch', path, { startsAt: at('10:30') }).expect(200)).body.data).toMatchObject({ status: 'pending', startsAt: at('10:30'), endsAt: at('11:30'), staff: { id: ownerId } })
      expect((await send('patch', path, { staffId }).expect(200)).body.data).toMatchObject({ status: 'confirmed', startsAt: at('10:30'), staff: { id: staffId } })
      expect((await client('patch', path, {}).expect(200)).body.data.status).toBe('confirmed')
      expect((await free())['10:30']).toEqual([ownerId])

      await send('post', '/bookings', { serviceId, startsAt: at('09:00'), staffId }).expect(201)
      expect((await client('patch', path, { startsAt: at('09:15') }).expect(409)).body.error.code).toBe('SLOT_TAKEN')

      expect((await client('post', `${path}/cancel`).expect(200)).body.data.status).toBe('cancelled')
      expect((await free())['10:30']).toEqual([ownerId, staffId])
      for (const [method, end, data] of [['post', '/cancel'], ['post', '/confirm'], ['patch', '', { startsAt: at('11:00') }]] as const) {
        expect((await send(method, path + end, data).expect(409)).body.error.code).toBe('CONFLICT')
      }
    })

    it("doesn't change a booking that has started", async () => {
      const { send, serviceId } = await createBusiness()
      const { id } = (await send('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data
      await db.query("update bookings set starts_at = now() - interval '1 minute' where id = $1", [id])
      await send('post', `/bookings/${id}/cancel`).expect(409)
      await send('patch', `/bookings/${id}`, { startsAt: at('11:00') }).expect(409)
    })

    it('hides bookings from anyone else, and lets all the staff handle them', async () => {
      const { serviceId, businessId, hire } = await createBusiness()
      const staff = await signIn((await hire('grace')).email)
      const [client, stranger, other] = [await createUser('client', 'client@example.com'), await createUser('client', 'stranger@example.com'), await createBusiness('other@example.com')]
      const { id } = (await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data
      for (const send of [stranger, other.send]) {
        await send('get', `/bookings?businessId=${businessId}`).expect(404)
        await send('patch', `/bookings/${id}`, { startsAt: at('11:00') }).expect(404)
        for (const action of ['confirm', 'cancel']) {
          const hidden = await send('post', `/bookings/${id}/${action}`).expect(404)
          expect(hidden.body).toEqual((await send('post', `/bookings/2000000000/${action}`).expect(404)).body)
        }
      }
      expect((await staff('get', `/bookings?businessId=${businessId}`).expect(200)).body.data).toHaveLength(1)
      await staff('post', `/bookings/${id}/confirm`).expect(200)
      await staff('post', `/bookings/${id}/cancel`).expect(200)
    })

    it('keeps a service and a staff member with bookings to come', async () => {
      const { send, serviceId, hire } = await createBusiness()
      const { id: staffId } = await hire('grace')
      await send('patch', `/services/${serviceId}`, { staffIds: [staffId] }).expect(200)
      const { id } = (await send('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data
      await send('delete', `/services/${serviceId}`).expect(409)
      await send('delete', `/staff/${staffId}`).expect(409)
      await send('post', `/bookings/${id}/cancel`).expect(200)
      await send('delete', `/staff/${staffId}`).expect(200)
      await send('delete', `/services/${serviceId}`).expect(200)
    })
  })

  describe('without anyone chosen', () => {
    /**
     * Creates a business where the owner and Grace both cut hair, and Grace alone gives massages.
     *
     * @returns The business, Grace's place, the massage's id, and `book`, which books as the owner.
     */
    const createTeam = async () => {
      const business = await createBusiness()
      const { send, businessId, serviceId, ownerId, hire } = business
      const grace = await hire('grace')
      await send('patch', `/services/${serviceId}`, { staffIds: [ownerId, grace.id] }).expect(200)
      const massageId: number = (await send('post', '/services', { businessId, name: 'Massage', duration: 60, price: 0, staffIds: [grace.id] }).expect(201)).body.data.id
      const book = async (time: string, data: object = {}, status = 201) => (await send('post', '/bookings', { serviceId, startsAt: at(time), ...data }).expect(status)).body.data as Booking
      return { ...business, grace, massageId, book }
    }

    it('waits for someone to take it, or to be given it', async () => {
      const { send, serviceId, ownerId, grace, massageId, book } = await createTeam()
      const client = await createUser('client', 'client@example.com')
      const booking = (await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data as Booking
      expect(bookingSchema.strict().safeParse(booking).success).toBe(true)
      expect(booking).toMatchObject({ status: 'pending', staff: null })

      const staff = await signIn(grace.email)
      expect((await staff('patch', `/bookings/${booking.id}`, { staffId: grace.id }).expect(200)).body.data).toMatchObject({ status: 'confirmed', staff: { id: grace.id }, startsAt: at('10:00') })
      expect((await send('patch', `/bookings/${booking.id}`, { staffId: ownerId }).expect(200)).body.data.staff.id).toBe(ownerId)

      // Moved, it still waits; and nobody else performs a massage.
      const other = await book('09:00')
      expect((await send('patch', `/bookings/${other.id}`, { startsAt: at('11:00') }).expect(200)).body.data).toMatchObject({ staff: null, startsAt: at('11:00') })
      expect((await book('09:00', { serviceId: massageId })).staff?.id).toBe(grace.id)
    })

    it('leaves both people free to choose, then only as many as there are', async () => {
      const { ownerId, grace, massageId, free, book } = await createTeam()
      const waiting = await book('10:00')
      expect((await free())['10:00']).toEqual([ownerId, grace.id])

      // Whoever holds it, both can still be chosen, once.
      expect((await book('10:00', { staffId: ownerId })).staff?.id).toBe(ownerId)
      await book('10:00', { serviceId: massageId }, 409)
      await book('10:00', {}, 409)
      expect((await free())['10:00']).toBeUndefined()
      expect(await db.query('select staff_id from bookings where id = $1', [waiting.id])).toEqual([{ staff_id: grace.id }])
    })

    it('swaps two that wait when one is taken', async () => {
      const { send, ownerId, grace, book } = await createTeam()
      const [first, second] = [await book('10:00'), await book('10:00')]
      const holders = await db.query<{ id: number; staff_id: number }[]>('select id, staff_id from bookings order by id')
      const other = holders.find(({ id }) => id === second.id)!.staff_id
      expect((await send('patch', `/bookings/${first.id}`, { staffId: other }).expect(200)).body.data.staff.id).toBe(other)
      const last = other === ownerId ? grace.id : ownerId
      await send('patch', `/bookings/${second.id}`, { staffId: other }).expect(409)
      await send('patch', `/bookings/${second.id}`, { staffId: last }).expect(200)
    })

    it('goes to someone else when who holds it is blocked, deactivated or deleted', async () => {
      const { send, businessId, ownerId, grace, book } = await createTeam()
      const { id } = await book('10:00')
      const holder = async () => (await db.query<{ staff_id: number }[]>('select staff_id from bookings where id = $1', [id]))[0]!.staff_id
      const hold = (staffId: number) => db.query('update bookings set staff_id = $1 where id = $2', [staffId, id])

      await hold(ownerId)
      const block = (await send('post', '/availability/blocked', { businessId, staffId: ownerId, startsAt: at('09:00'), endsAt: at('12:00') }).expect(201)).body.data
      expect(block.bookings).toEqual([])
      expect(await holder()).toBe(grace.id)
      // Nobody else is left: it's kept, and Grace too.
      await send('delete', `/staff/${grace.id}`).expect(409)
      expect((await send('get', '/staff?businessId=' + businessId).expect(200)).body.data.every(({ isActive }: Staff) => isActive)).toBe(true)

      await send('delete', `/availability/blocked/${block.id}`).expect(200)
      await send('post', `/staff/${grace.id}/deactivate`).expect(200)
      expect(await holder()).toBe(ownerId)
      await send('post', `/staff/${grace.id}/reactivate`).expect(200)
      await hold(grace.id)
      await send('delete', `/staff/${grace.id}`).expect(200)
      expect(await holder()).toBe(ownerId)
    })

    it('never promises more than the team can do, asked for all at once', async () => {
      const { send, serviceId, ownerId, grace, massageId } = await createTeam()
      const bodies = [{ serviceId }, { serviceId, staffId: ownerId }, { serviceId, staffId: grace.id }, { serviceId: massageId }]
      const answers = await Promise.all(Array.from({ length: 16 }, (_, index) => send('post', '/bookings', { ...bodies[index % 4], startsAt: at('10:00') })))
      expect(answers.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 201, ...Array(14).fill(409)])
      const taken = await db.query<{ staff_id: number }[]>('select staff_id from bookings')
      expect(new Set(taken.map(({ staff_id }) => staff_id)).size).toBe(2)
    })
  })

  describe('a team', () => {
    it('of six takes six bookings at once, without its owner, whoever is chosen', async () => {
      const { send, businessId, ownerId, hire } = await createBusiness()
      const team = await Promise.all(['a', 'b', 'c', 'd', 'e', 'f'].map((name) => hire(`grace-${name}`)))
      const { id: serviceId, staffIds } = (await send('post', '/services', { businessId, name: 'Nails', duration: 60, price: 0 }).expect(201)).body.data
      expect(staffIds).not.toContain(ownerId)
      const answers = await Promise.all(Array.from({ length: 10 }, (_, index) => send('post', '/bookings', { serviceId, startsAt: at('10:00'), ...(index % 3 === 0 && { staffId: team[index % 6]!.id }) })))
      const statuses = answers.map(({ status }) => status)
      // The same person may have been asked for twice; the others fill up with whoever is left.
      for (let left = 6 - statuses.filter((status) => status === 201).length; left > 0; left--) await send('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)
      await send('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(409)
      expect((await send('get', `/availability?serviceId=${serviceId}&date=${MONDAY}`).expect(200)).body.data.slots.map(({ startsAt }: { startsAt: string }) => startsAt.slice(11, 16))).toEqual(['09:00', '11:00'])
    })
  })

  describe('resources', () => {
    /**
     * Creates a restaurant with two tables, for 2 and 4, and an hour-long service to book them.
     *
     * @returns The business, the ids of the service and the tables, a client, and `times`, the free ones.
     */
    const createRestaurant = async () => {
      const business = await createBusiness()
      const { send, businessId } = business
      const [tableType, roomType] = await Promise.all(['Table', 'Room'].map(async (name) => (await db.query<{ id: number }[]>('insert into resource_types (name) values ($1) returning id', [name]))[0]!.id))
      const add = async (name: string, capacity: number, typeId = tableType) => (await send('post', '/resources', { businessId, typeId, name, capacity }).expect(201)).body.data as Resource
      const [big, small] = [await add('Big', 4), await add('Small', 2)]
      // Never booked by a service of another type.
      const room = await add('Upstairs', 50, roomType)
      const dinner: number = (await send('post', '/services', { businessId, resourceTypeId: tableType, name: 'Dinner', duration: 60, price: 0 }).expect(201)).body.data.id
      const times = async (query = '') => ((await send('get', `/availability?serviceId=${dinner}&date=${MONDAY}${query}`).expect(200)).body.data as Availability).slots.map(({ startsAt }) => startsAt.slice(11, 16))
      return { ...business, tableType: tableType!, dinner, big, small, room, times, client: await createUser('client', 'client@example.com') }
    }

    it('take the smallest that fits, until none is left, and the staff see them', async () => {
      const { businessId, dinner, big, small, times, hire, client } = await createRestaurant()
      const book = (guests: number, status = 201) => client('post', '/bookings', { serviceId: dinner, startsAt: at('10:00'), guests }).expect(status)
      const first = (await book(2)).body.data as Booking
      expect(bookingSchema.strict().safeParse(first).success).toBe(true)
      expect(first).toMatchObject({ status: 'pending', staff: null, resource: { id: small.id, name: 'Small', type: 'Table' }, guests: 2 })
      expect((await book(5, 409)).body.error.code).toBe('SLOT_TAKEN')
      expect((await book(1)).body.data.resource.id).toBe(big.id)
      await book(1, 409)
      expect(await times()).toEqual(['09:00', '11:00'])
      expect(await times('&guests=4')).toEqual(['09:00', '11:00'])
      expect(await times('&guests=5')).toEqual([])

      const staff = await signIn((await hire('grace')).email)
      expect((await staff('get', `/bookings?businessId=${businessId}`).expect(200)).body.data).toHaveLength(2)
      await staff('post', `/bookings/${first.id}/confirm`).expect(200)
    })

    it('are given once each to those who ask at once, whatever the staff does', async () => {
      const { send, serviceId, businessId, ownerId, dinner } = await createRestaurant()
      await send('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)
      await send('post', '/availability/blocked', { businessId, staffId: ownerId, startsAt: MONDAY, endsAt: MONDAY }).expect(201)
      const answers = await Promise.all(Array.from({ length: 10 }, () => send('post', '/bookings', { serviceId: dinner, startsAt: at('10:00'), guests: 2 })))
      expect(answers.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 201, ...Array(8).fill(409)])
      const copy = await db.query('insert into bookings (business_id, service_id, resource_id, guests, customer_id, starts_at, ends_at, confirms_at) select business_id, service_id, resource_id, guests, customer_id, starts_at, ends_at, confirms_at from bookings where resource_id is not null limit 1').then(() => '', (error: Error) => error.message)
      expect(copy).toContain('bookings_resource_no_overlap')
    })

    it('close with the business', async () => {
      const { send, businessId, dinner, times } = await createRestaurant()
      const { id } = (await send('post', '/bookings', { serviceId: dinner, startsAt: at('10:00'), guests: 2 }).expect(201)).body.data
      const block = (await send('post', '/availability/blocked', { businessId, startsAt: at('10:00'), endsAt: at('12:00') }).expect(201)).body.data
      expect(block.bookings.map((booking: Booking) => booking.id)).toEqual([id])
      expect(await times()).toEqual(['09:00'])
    })

    it('change with the guests, or by the business', async () => {
      const { send, dinner, big, small, room, client } = await createRestaurant()
      const { id } = (await client('post', '/bookings', { serviceId: dinner, startsAt: at('10:00'), guests: 2 }).expect(201)).body.data
      const change = async (who: typeof send, data: object, status = 200) => (await who('patch', `/bookings/${id}`, data).expect(status)).body
      expect((await change(client, { guests: 3 })).data).toMatchObject({ guests: 3, resource: { id: big.id }, startsAt: at('10:00') })
      await change(client, { guests: 5 }, 409)
      await change(client, { resourceId: big.id }, 403)
      for (const wrong of [small.id, room.id]) await change(send, { resourceId: wrong }, 409)
      expect((await change(client, { guests: 1, startsAt: at('11:00') })).data).toMatchObject({ guests: 1, resource: { id: small.id } })
      expect((await change(send, { resourceId: big.id })).data).toMatchObject({ status: 'confirmed', guests: 1, resource: { id: big.id } })
    })

    it('are for one guest unless told otherwise and nobody in particular, and the other services take neither', async () => {
      const { send, serviceId, ownerId, dinner, big } = await createRestaurant()
      const startsAt = at('10:00')
      await send('post', '/bookings', { serviceId: dinner, startsAt, guests: 0 }).expect(400)
      await send('post', '/bookings', { serviceId: dinner, startsAt, guests: 2, staffId: ownerId }).expect(404)
      await send('post', '/bookings', { serviceId, startsAt, guests: 2 }).expect(400)
      await send('get', `/availability?serviceId=${serviceId}&date=${MONDAY}&guests=2`).expect(400)
      const { id } = (await send('post', '/bookings', { serviceId, startsAt }).expect(201)).body.data
      expect((await send('post', '/bookings', { serviceId: dinner, startsAt }).expect(201)).body.data).toMatchObject({ guests: 1, staff: null })
      for (const change of [{ guests: 2 }, { resourceId: big.id }]) await send('patch', `/bookings/${id}`, change).expect(400)
    })

    it('are managed by the owner and managers', async () => {
      const { send, businessId, tableType, big, small, room, hire, client } = await createRestaurant()
      const [manager, staff, stranger] = [await signIn((await hire('boss', 'manager')).email), await signIn((await hire('grace')).email), (await createBusiness('other@example.com')).send]
      const listed = (await staff('get', `/resources?businessId=${businessId}`).expect(200)).body.data
      expect(resourceSchema.strict().array().safeParse(listed).success).toBe(true)
      expect(listed).toEqual([big, small, room])

      const table = { businessId, typeId: tableType, name: 'Third', capacity: 8 }
      await staff('post', '/resources', table).expect(403)
      await client('get', `/resources?businessId=${businessId}`).expect(403)
      await stranger('post', '/resources', table).expect(404)
      await send('post', '/resources', { ...table, typeId: 2_000_000_000 }).expect(404)
      await stranger('get', `/resources?businessId=${businessId}`).expect(404)
      for (const id of [big.id, 2_000_000_000]) await stranger('patch', `/resources/${id}`, { capacity: 1 }).expect(404)
      const { id } = (await manager('post', '/resources', table).expect(201)).body.data
      expect((await manager('post', '/resources', table).expect(409)).body.error.code).toBe('CONFLICT')
      await manager('patch', `/resources/${id}`, { name: 'Big' }).expect(409)
      for (const change of [{ businessId }, { typeId: tableType }]) await manager('patch', `/resources/${id}`, change).expect(400)
      await manager('delete', `/resources/${id}`).expect(403)
      await send('delete', `/resources/${id}`).expect(200)
    })

    it('are kept, with enough capacity, while booked', async () => {
      const { send, dinner, big } = await createRestaurant()
      const booking = (await send('post', '/bookings', { serviceId: dinner, startsAt: at('10:00'), guests: 3 }).expect(201)).body.data
      await send('patch', `/resources/${big.id}`, { capacity: 2 }).expect(409)
      expect((await send('patch', `/resources/${big.id}`, { capacity: 3, name: 'Round' }).expect(200)).body.data).toMatchObject({ capacity: 3, name: 'Round' })
      await send('delete', `/resources/${big.id}`).expect(409)
      await send('post', `/bookings/${booking.id}/cancel`).expect(200)
      await send('delete', `/resources/${big.id}`).expect(200)
    })

    it('get a type an owner suggests once an admin approves it', async () => {
      const { send, businessId } = await createBusiness()
      const other = await createUser('owner', 'other@example.com')
      const admin = await createUser('admin', 'admin@example.com')
      const names = async (who: typeof send) => (await who('get', '/resources/types').expect(200)).body.data.map(({ name }: { name: string }) => name)
      const kayak = (await send('post', '/resources/types', { name: 'Kayak' }).expect(201)).body.data
      expect(kayak.isApproved).toBe(false)
      expect([await names(send), await names(other), await names(admin)]).toEqual([['Kayak'], [], ['Kayak']])
      await other('post', '/resources/types', { name: 'Kayak' }).expect(409)

      const use = async (status: number) => {
        await send('post', '/resources', { businessId, typeId: kayak.id, name: 'Kayak 1' }).expect(status)
        await send('post', '/services', { businessId, resourceTypeId: kayak.id, name: 'Trip', duration: 60, price: 0 }).expect(status)
      }
      await use(404)
      for (let time = 0; time < 2; time++) expect((await admin('post', `/resources/types/${kayak.id}/approve`).expect(200)).body.data.isApproved).toBe(true)
      expect(await names(other)).toEqual(['Kayak'])
      await use(201)

      const refused = (await other('post', '/resources/types', { name: 'Nonsense' }).expect(201)).body.data
      await admin('delete', `/resources/types/${refused.id}`).expect(200)
      await admin('post', `/resources/types/${refused.id}/approve`).expect(404)
      expect(await names(other)).toEqual(['Kayak'])
    })

    it('have types only admins change, the same for everyone', async () => {
      const { send, businessId, tableType, dinner, client } = await createRestaurant()
      const admin = await createUser('admin', 'admin@example.com')
      await client('post', '/resources/types', { name: 'Kayak' }).expect(403)
      for (const user of [send, client]) {
        await user('patch', `/resources/types/${tableType}`, { name: 'Kayak' }).expect(403)
        await user('delete', `/resources/types/${tableType}`).expect(403)
        await user('post', `/resources/types/${tableType}/approve`).expect(403)
      }
      const kayak = (await admin('post', '/resources/types', { name: ' Kayak ' }).expect(201)).body.data
      expect(resourceTypeSchema.strict().safeParse(kayak).success).toBe(true)
      await admin('post', '/resources/types', { name: 'Kayak' }).expect(409)
      expect((await admin('patch', `/resources/types/${kayak.id}`, { name: 'Canoe' }).expect(200)).body.data.name).toBe('Canoe')
      expect((await client('get', '/resources/types').expect(200)).body.data.map(({ name }: { name: string }) => name)).toEqual(['Canoe', 'Room', 'Table'])
      await request(app.getHttpServer()).get('/resources/types').expect(401)

      // Kept while a service or a resource has it.
      const { id } = (await send('post', '/services', { businessId, resourceTypeId: kayak.id, name: 'Trip', duration: 60, price: 0 }).expect(201)).body.data
      await admin('delete', `/resources/types/${kayak.id}`).expect(409)
      await send('delete', `/services/${id}`).expect(200)
      await admin('delete', `/resources/types/${kayak.id}`).expect(200)
      await admin('delete', `/resources/types/${kayak.id}`).expect(404)
      await send('delete', `/services/${dinner}`).expect(200)
      await admin('delete', `/resources/types/${tableType}`).expect(409)
    })
  })

  describe('the last two hours', () => {
    it('are for the business only to change or cancel', async () => {
      const { send, serviceId } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      const { id } = (await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data
      const startIn = (minutes: number) => db.query('update bookings set starts_at = now() + $1 * interval \'1 minute\', ends_at = now() + ($1 + 60) * interval \'1 minute\' where id = $2', [minutes, id])
      await startIn(119)
      for (const answer of [await client('post', `/bookings/${id}/cancel`).expect(409), await client('patch', `/bookings/${id}`, { startsAt: at('11:00') }).expect(409)]) {
        expect(answer.body.error).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('2 hours') })
      }
      await send('post', `/bookings/${id}/confirm`).expect(200)
      await startIn(121)
      await client('patch', `/bookings/${id}`, { startsAt: at('09:00') }).expect(200)
      await startIn(5)
      await send('post', `/bookings/${id}/cancel`).expect(200)
    })
  })

  describe('emails', () => {
    /**
     * Confirms what is due, as every minute, and waits for the emails about bookings.
     *
     * @returns Who got which, since the last call.
     */
    const emails = async () => {
      await app.get(BookingsTasks).sendConfirmations()
      await Bun.sleep(200)
      return mailbox.sent.splice(0).filter(({ subject }) => subject.startsWith('Booking')).map(({ to, subject }) => `${to} ${subject.split(':')[0]}`)
    }

    it('tell the customer, once, and never the business', async () => {
      const { send, serviceId } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      mailbox.sent = []
      const { id } = (await client('post', '/bookings', { serviceId, startsAt: at('09:00') }).expect(201)).body.data
      expect(await emails()).toEqual(['client@example.com Booking received'])

      await db.query("update bookings set confirms_at = now() where id = $1", [id])
      expect(await emails()).toEqual(['client@example.com Booking confirmed'])
      expect(await emails()).toEqual([])

      await send('patch', `/bookings/${id}`, { startsAt: at('10:00') }).expect(200)
      expect(await emails()).toEqual(['client@example.com Booking changed'])
      await client('patch', `/bookings/${id}`, { startsAt: at('11:00') }).expect(200)
      expect(await emails()).toEqual([])
      await send('post', `/bookings/${id}/confirm`).expect(200)
      expect(await emails()).toEqual(['client@example.com Booking confirmed'])
      await send('post', `/bookings/${id}/cancel`).expect(200)
      expect(await emails()).toEqual(['client@example.com Booking cancelled'])

      const own = (await client('post', '/bookings', { serviceId, startsAt: at('09:00') }).expect(201)).body.data
      await client('post', `/bookings/${own.id}/cancel`).expect(200)
      expect(await emails()).toEqual(['client@example.com Booking received'])
    })

    it('say nothing more when someone takes a booking, and who once they had someone', async () => {
      const { send, serviceId, ownerId, hire } = await createBusiness()
      const { id: staffId } = await hire('grace')
      await send('patch', `/services/${serviceId}`, { staffIds: [ownerId, staffId] }).expect(200)
      const client = await createUser('client', 'client@example.com')
      mailbox.sent = []
      const { id } = (await client('post', '/bookings', { serviceId, startsAt: at('09:00') }).expect(201)).body.data
      await emails()
      await send('patch', `/bookings/${id}`, { staffId }).expect(200)
      expect(await emails()).toEqual(['client@example.com Booking confirmed'])
      await send('patch', `/bookings/${id}`, { staffId: ownerId }).expect(200)
      expect(await emails()).toEqual(['client@example.com Booking changed'])
    })

    it('wait for a placeholder to get an account', async () => {
      const { send, serviceId } = await createBusiness()
      const { id } = (await send('post', '/bookings', { serviceId, startsAt: at('09:00'), customer: WALK_IN }).expect(201)).body.data
      await send('patch', `/bookings/${id}`, { startsAt: at('10:00') }).expect(200)
      mailbox.sent = []
      expect(await emails()).toEqual([])
      await signUp('real@example.com', WALK_IN.phone)
      expect(await emails()).toEqual(['real@example.com Booking confirmed'])
    })
  })

  describe('for a customer', () => {
    it('is for the people of the business, and finds the same customer in every business', async () => {
      const ada = await createBusiness('ada@example.com')
      const bob = await createBusiness('bob@example.com')
      const staff = await signIn((await ada.hire('grace')).email)
      const client = await createUser('client', 'client@example.com')
      await client('post', '/bookings', { serviceId: ada.serviceId, startsAt: at('09:00'), customer: WALK_IN }).expect(403)
      await bob.send('post', '/bookings', { serviceId: ada.serviceId, startsAt: at('09:00'), customer: WALK_IN }).expect(403)
      await staff('post', '/bookings', { serviceId: ada.serviceId, startsAt: at('09:00'), customer: { ...WALK_IN, phone: '20 123 456' } }).expect(400)

      const first = (await staff('post', '/bookings', { serviceId: ada.serviceId, startsAt: at('09:00'), customer: WALK_IN }).expect(201)).body.data as Booking
      const second = (await bob.send('post', '/bookings', { serviceId: bob.serviceId, startsAt: at('09:00'), customer: { ...WALK_IN, firstName: 'Other' } }).expect(201)).body.data as Booking
      expect(first).toMatchObject({ status: 'confirmed', customer: WALK_IN })
      expect(second.customer).toEqual(first.customer)
      expect(await db.query('select id from users where email is null')).toHaveLength(1)
    })

    it('makes one customer of a new number booked twice at once', async () => {
      const [ada, bob] = [await createBusiness('ada@example.com'), await createBusiness('bob@example.com')]
      const answers = await Promise.all([ada, bob].map(({ send, serviceId }) => send('post', '/bookings', { serviceId, startsAt: at('09:00'), customer: WALK_IN }).expect(201)))
      expect(new Set(answers.map(({ body }) => body.data.customer.id)).size).toBe(1)
    })

    it('leaves no customer behind when the time is taken', async () => {
      const { send, serviceId } = await createBusiness()
      await send('post', '/bookings', { serviceId, startsAt: at('08:00'), customer: WALK_IN }).expect(409)
      expect(await db.query('select id from users where email is null')).toEqual([])
    })

    it('gives all the bookings to whoever signs up with the number, verified or not', async () => {
      const [ada, bob] = [await createBusiness('ada@example.com'), await createBusiness('bob@example.com')]
      for (const { send, serviceId } of [ada, bob]) await send('post', '/bookings', { serviceId, startsAt: at('09:00'), customer: WALK_IN }).expect(201)

      // An owner must verify their address first: nothing moves.
      await request(app.getHttpServer()).post('/auth/register').send({ email: 'never@example.com', password: PASSWORD, firstName: 'No', lastName: 'One', role: 'owner', phone: WALK_IN.phone }).expect(201)
      expect(await db.query('select id from users where email is null')).toHaveLength(1)

      const client = await signUp('real@example.com', WALK_IN.phone)
      const mine = (await client('get', '/bookings').expect(200)).body.data as Booking[]
      expect(mine.map(({ business }) => business.id).sort((a, b) => a - b)).toEqual([ada.businessId, bob.businessId].sort((a, b) => a - b))
      expect(mine[0]!.customer).toMatchObject({ firstName: 'Real', phone: WALK_IN.phone })
      expect(await db.query('select id from users where email is null')).toEqual([])

      // From now on the number is theirs, for the businesses and for anyone else signing up.
      await ada.send('post', '/bookings', { serviceId: ada.serviceId, startsAt: at('10:00'), customer: WALK_IN }).expect(201)
      expect((await client('get', '/bookings').expect(200)).body.data).toHaveLength(3)
      const taken = await request(app.getHttpServer()).post('/auth/register').send({ email: 'thief@example.com', password: PASSWORD, firstName: 'A', lastName: 'B', phone: WALK_IN.phone }).expect(409)
      expect(taken.body.error.code).toBe('PHONE_ALREADY_USED')
    })

    it('gives them to an existing account that adds the number, unless another has it', async () => {
      const { send, serviceId } = await createBusiness()
      await send('post', '/bookings', { serviceId, startsAt: at('09:00'), customer: WALK_IN }).expect(201)
      const [client, other] = [await createUser('client', 'client@example.com'), await createUser('client', 'other@example.com')]
      expect((await client('patch', '/users/me', { phone: WALK_IN.phone }).expect(200)).body.data.phone).toBe(WALK_IN.phone)
      expect((await client('get', '/bookings').expect(200)).body.data).toHaveLength(1)
      expect((await other('patch', '/users/me', { phone: WALK_IN.phone }).expect(409)).body.error.code).toBe('PHONE_ALREADY_USED')

      await client('patch', '/users/me', { phone: null }).expect(200)
      await other('patch', '/users/me', { phone: WALK_IN.phone }).expect(200)
      expect((await other('get', '/bookings').expect(200)).body.data).toEqual([])
      expect((await client('get', '/bookings').expect(200)).body.data).toHaveLength(1)
    })

    it('lets an unverified client book, and keeps their account and bookings', async () => {
      const { serviceId } = await createBusiness()
      const client = await signUp('new@example.com', WALK_IN.phone)
      await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)
      await db.query("update users set created_at = now() - interval '1 year'")
      await db.query('delete from user_sessions')
      expect(await app.get(UsersService).deleteUnverified(60)).toBe(0)

      const users = app.get(UsersService)
      const { id, email } = (await users.findByEmail('new@example.com'))!
      expect(await users.verifyEmail(id, email)).toBe(true)
      expect(await users.findById(id)).toMatchObject({ phone: WALK_IN.phone, emailVerifiedAt: expect.any(String) })
    })

    it('verifies the second of two owners with one number, without the number', async () => {
      const users = app.get(UsersService)
      const [first, second] = [await users.create({ email: 'a@example.com', password: PASSWORD, firstName: 'A', lastName: 'A', role: 'owner', phone: WALK_IN.phone }), await users.create({ email: 'b@example.com', password: PASSWORD, firstName: 'B', lastName: 'B', role: 'owner', phone: WALK_IN.phone })]
      for (const { id, email } of [first, second]) expect(await users.verifyEmail(id, email)).toBe(true)
      expect((await users.findById(first.id))!.phone).toBe(WALK_IN.phone)
      expect(await users.findById(second.id)).toMatchObject({ phone: null, emailVerifiedAt: expect.any(String) })
      await signIn('a@example.com')
    })

    it('keeps placeholders out of the accounts, and from the unverified ones deleted', async () => {
      const { send, serviceId } = await createBusiness()
      const { customer } = (await send('post', '/bookings', { serviceId, startsAt: at('09:00'), customer: WALK_IN }).expect(201)).body.data as Booking
      await db.query("update users set created_at = now() - interval '1 year'")
      const admin = await createUser('admin', 'admin@example.com')
      await admin('post', `/users/${customer.id}/deactivate`).expect(404)
      expect(await app.get(UsersService).deleteUnverified(60)).toBe(0)
      expect(await db.query('select is_active from users where id = $1', [customer.id])).toEqual([{ is_active: true }])
    })
  })
})
