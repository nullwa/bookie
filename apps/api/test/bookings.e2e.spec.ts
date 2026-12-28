import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getStorageToken } from '@nestjs/throttler'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { bookingSchema } from '@bookie/kit'
import type { Availability, Booking, MailMessage, Staff, StaffRole, UserRole } from '@bookie/kit'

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
    await db.query('truncate table users, login_attempts cascade')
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

    it('chooses someone free, and gives a time to one of several who ask at once', async () => {
      const { send, serviceId, ownerId, hire, free } = await createBusiness()
      const { id } = await hire('grace')
      await send('patch', `/services/${serviceId}`, { staffIds: [ownerId, id] }).expect(200)
      const answers = await Promise.all(Array.from({ length: 15 }, () => send('post', '/bookings', { serviceId, startsAt: at('10:00') })))
      expect(answers.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 201, ...Array(13).fill(409)])
      expect(answers.filter(({ status }) => status === 201).map(({ body }) => body.data.staff.id).sort((a, b) => a - b)).toEqual([ownerId, id].sort((a, b) => a - b))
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
      expect(await copy()).toContain('bookings_no_overlap')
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
