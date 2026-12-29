import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { SchedulerRegistry } from '@nestjs/schedule'
import { Test } from '@nestjs/testing'
import { getStorageToken } from '@nestjs/throttler'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { BOOKINGS_PER_PAGE, BOOKING_CHANGE_NOTICE, blockedTimeSchema, bookingPageSchema, businessCustomerPageSchema, businessCustomerSchema, businessProfileSchema, businessSchema, businessWithBookingsSchema, bookingSchema, openingHoursSchema, resourceSchema, resourceTypeSchema, serviceWithBookingsSchema, staffWithBookingsSchema } from '@bookie/kit'
import type { Availability, BlockedTime, Booking, BusinessCustomer, BusinessCustomerPage, BusinessWithBookings, MailMessage, Resource, Staff, StaffRole, UserRole } from '@bookie/kit'

import { AppModule } from '@/app.module'
import { BookingsTasks } from '@/modules/bookings/bookings.task'
import { BusinessesTasks } from '@/modules/businesses/businesses.task'
import { MailService } from '@/modules/mail/mail.service'
import { UsersService } from '@/modules/users/users.service'

/**
 * The password of every account the tests create.
 */
const PASSWORD = 'correct horse battery'

/**
 * A Monday two or three weeks ahead: none of its times has passed, and clients can book it.
 */
const MONDAY = (() => {
  const date = new Date(Date.now() + 14 * 86_400_000)
  date.setUTCDate(date.getUTCDate() + ((8 - date.getUTCDay()) % 7))
  return date.toISOString().slice(0, 10)
})()

/**
 * A date some days from {@link MONDAY}.
 *
 * @param days How many, before it if negative.
 * @returns The date, as `YYYY-MM-DD`.
 */
const fromMonday = (days: number) => new Date(Date.parse(MONDAY) + days * 86_400_000).toISOString().slice(0, 10)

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
    // The tests run the tasks themselves: one running on its own at the turn of a minute would act before them.
    for (const job of app.get(SchedulerRegistry).getCronJobs().values()) void job.stop()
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
    it('books a free time for the signed-in client, pending until the business confirms it, and takes it', async () => {
      const { send, businessId, serviceId, ownerId, free } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      const booking = (await client('post', '/bookings', { serviceId, startsAt: `${MONDAY}T11:00:00+01:00` }).expect(201)).body.data as Booking
      expect(bookingSchema.strict().safeParse(booking).success).toBe(true)
      expect(booking).toMatchObject({ status: 'pending', startsAt: at('10:00'), endsAt: at('11:00'), business: { id: businessId, name: 'Salon' }, service: { id: serviceId }, staff: { id: ownerId }, customer: { firstName: 'Ada', phone: expect.any(String) } })
      expect(booking.confirmedAt).toBeNull()

      expect(Object.keys(await free())).toEqual(['09:00', '11:00'])
      for (const startsAt of ['10:00', '09:30', '10:45']) expect((await client('post', '/bookings', { serviceId, startsAt: at(startsAt) }).expect(409)).body.error.code).toBe('SLOT_TAKEN')
      await client('post', '/bookings', { serviceId, startsAt: at('11:00') }).expect(201)

      for (const list of [await client('get', '/bookings').expect(200), await send('get', `/bookings?businessId=${businessId}`).expect(200)]) {
        expect(list.body.data.bookings.map(({ startsAt }: Booking) => startsAt)).toEqual([at('10:00'), at('11:00')])
      }
      expect((await send('get', '/bookings').expect(200)).body.data.bookings).toEqual([])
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
      const client = await createUser('client', 'client@example.com')
      for (const startsAt of ['2020-01-06T10:00:00Z', at('08:00'), at('11:15'), at('09:30'), at('10:05'), `${fromMonday(1)}T10:00:00Z`]) {
        expect((await client('post', '/bookings', { serviceId, startsAt }).expect(409)).body.error.code, startsAt).toBe('SLOT_TAKEN')
      }
      await send('post', '/bookings', { serviceId, startsAt: MONDAY }).expect(400)
    })

    it('runs over midnight while the business is open, and is shown if it no longer is', async () => {
      const { send, businessId, serviceId } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      const setHours = async (closesAt: string) => (await send('put', '/availability/hours', { businessId, hours: [{ weekday: 1, opensAt: '18:00', closesAt }] }).expect(200)).body.data.bookings as Booking[]
      const book = async (startsAt: string, status = 201) => (await client('post', '/bookings', { serviceId, startsAt }).expect(status)).body.data as Booking
      await setHours('02:00')
      const late = await book(at('23:30'))
      expect(late).toMatchObject({ endsAt: `${fromMonday(1)}T00:30:00.000Z`, isOutsideHours: false })
      await book(`${fromMonday(1)}T00:15:00.000Z`, 409)
      const last = await book(`${fromMonday(1)}T01:00:00.000Z`)
      await book(`${fromMonday(1)}T01:15:00.000Z`, 409)
      expect(await setHours('02:00')).toEqual([])
      expect((await setHours('01:00')).map(({ id }) => id)).toEqual([last.id])
      expect((await setHours('24:00')).map(({ id }) => id)).toEqual([late.id, last.id])
    })

    it('waits for anyone of the business to confirm it, however long', async () => {
      const { serviceId, hire } = await createBusiness()
      const staff = await signIn((await hire('grace')).email)
      const client = await createUser('client', 'client@example.com')
      const { id } = (await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data
      await db.query("update bookings set created_at = now() - interval '10 days' where id = $1", [id])
      expect((await client('get', '/bookings').expect(200)).body.data.bookings[0].status).toBe('pending')
      expect((await staff('post', `/bookings/${id}/confirm`).expect(200)).body.data).toMatchObject({ status: 'confirmed', confirmedAt: expect.any(String) })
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
      const copy = () => db.query("insert into bookings (business_id, service_id, staff_id, customer_id, price, currency, starts_at, ends_at, confirmed_at) select business_id, service_id, staff_id, customer_id, price, currency, starts_at + interval '30 minutes', ends_at + interval '30 minutes', confirmed_at from bookings where id = $1", [id]).then(() => '', (error: Error) => error.message)
      expect(await copy()).toContain('bookings_staff_busy_until_exclusion')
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

    it("doesn't change a booking that has started, but lets the business cancel it until it ends", async () => {
      const { send, serviceId } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      const { id } = (await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data
      await db.query("update bookings set starts_at = now() - interval '1 minute' where id = $1", [id])
      await client('post', `/bookings/${id}/cancel`).expect(409)
      await send('patch', `/bookings/${id}`, { startsAt: at('11:00') }).expect(409)
      await db.query("update bookings set starts_at = now() - interval '2 minutes', ends_at = now() - interval '1 minute' where id = $1", [id])
      await send('post', `/bookings/${id}/cancel`).expect(409)
      await db.query("update bookings set ends_at = now() + interval '1 minute' where id = $1", [id])
      expect((await send('post', `/bookings/${id}/cancel`).expect(200)).body.data.status).toBe('cancelled')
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
      expect((await staff('get', `/bookings?businessId=${businessId}`).expect(200)).body.data.bookings).toHaveLength(1)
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

  describe('lists', () => {
    it('give the bookings of some days and statuses, where the business is', async () => {
      const { send, businessId, serviceId } = await createBusiness()
      await send('patch', `/businesses/mine/${businessId}`, { timezone: 'Pacific/Auckland' }).expect(200)
      const client = await createUser('client', 'client@example.com')
      const book = async (who: typeof send, startsAt: string) => (await who('post', '/bookings', { serviceId, startsAt }).expect(201)).body.data.id as number
      // 10:00 UTC on Monday is still Monday in Auckland; 13:00 is already Tuesday.
      const [monday, tuesday, nextWeek] = [await book(send, at('10:00')), await book(send, at('13:00')), await book(send, `${fromMonday(7)}T10:00:00.000Z`)]
      await db.query('update bookings set confirmed_at = null where id = $1', [tuesday])
      const read = async (query: string, who = send) => {
        const { data } = (await who('get', `/bookings?${query}`).expect(200)).body
        expect(bookingPageSchema.strict().safeParse(data).success).toBe(true)
        expect(data).toMatchObject({ page: 1, perPage: BOOKINGS_PER_PAGE, total: data.bookings.length })
        return (data.bookings as Booking[]).map(({ id }) => id)
      }
      const mine = `businessId=${businessId}`
      expect(await read(mine)).toEqual([monday, tuesday, nextWeek])
      expect(await read(`${mine}&order=desc`)).toEqual([nextWeek, tuesday, monday])
      expect(await read(`${mine}&from=${MONDAY}&to=${MONDAY}`)).toEqual([monday])
      expect(await read(`${mine}&from=${fromMonday(1)}`)).toEqual([tuesday, nextWeek])
      expect(await read(`from=${fromMonday(1)}&to=${fromMonday(6)}`)).toEqual([tuesday])
      expect(await read(`${mine}&status=pending`)).toEqual([tuesday])
      await send('post', `/bookings/${monday}/cancel`).expect(200)
      expect(await read(`${mine}&status=pending,confirmed`)).toEqual([tuesday, nextWeek])
      expect(await read(mine, send)).toHaveLength(3)
      expect(await read('', client)).toEqual([])

      for (const query of ['status=open', 'status=', 'from=2027-02-30', `from=${fromMonday(1)}&to=${MONDAY}`, 'customerId=1', 'page=0', 'order=up']) await send('get', `/bookings?${query}`).expect(400)
      await client('get', `/bookings?${mine}`).expect(404)
    })

    it('filter by the status each booking shows', async () => {
      const { send, businessId, serviceId } = await createBusiness()
      const times = ['06:00', '07:00', '08:00', '09:00', '10:00', '11:00']
      const ids: number[] = []
      for (const time of times) ids.push((await send('post', '/bookings', { serviceId, startsAt: at(time) }).expect(201)).body.data.id)
      const change = (index: number, set: string) => db.query(`update bookings set ${set} where id = $1`, [ids[index]])
      const past = (hours: number) => `starts_at = now() - interval '${hours + 1} hours', ends_at = now() - interval '${hours} hours'`
      await change(0, past(1))
      await change(1, `${past(3)}, came = false`)
      await change(2, `${past(5)}, came = true`)
      await change(3, 'cancelled_at = now()')
      await change(4, 'confirmed_at = null')
      const all = (await send('get', `/bookings?businessId=${businessId}`).expect(200)).body.data.bookings as Booking[]
      expect(all.map(({ status }) => status).sort()).toEqual(['cancelled', 'completed', 'completed', 'confirmed', 'no_show', 'pending'])
      for (const status of new Set(all.map((booking) => booking.status))) {
        const { bookings } = (await send('get', `/bookings?businessId=${businessId}&status=${status}`).expect(200)).body.data
        expect(bookings).toEqual(all.filter((booking) => booking.status === status))
      }
    })

    it('come page by page', async () => {
      const { send, businessId, serviceId } = await createBusiness()
      await send('post', '/bookings', { serviceId, startsAt: at('09:00') }).expect(201)
      await db.query("insert into bookings (business_id, service_id, staff_id, customer_id, price, currency, starts_at, ends_at, confirmed_at) select business_id, service_id, staff_id, customer_id, price, currency, starts_at + n * interval '1 day', ends_at + n * interval '1 day', now() from bookings, generate_series(1, $1::int) n", [BOOKINGS_PER_PAGE])
      const page = async (number: number) => (await send('get', `/bookings?businessId=${businessId}&page=${number}`).expect(200)).body.data
      const [first, second, third] = [await page(1), await page(2), await page(3)]
      expect([first, second, third].map(({ bookings, total }) => [bookings.length, total])).toEqual([[BOOKINGS_PER_PAGE, 101], [1, 101], [0, 101]])
      expect(new Set([...first.bookings, ...second.bookings].map(({ id }: Booking) => id)).size).toBe(101)
    })

    it('give the customers of a business to those who work there', async () => {
      const { send, businessId, serviceId, hire } = await createBusiness()
      const staff = await signIn((await hire('grace')).email)
      const client = await createUser('client', 'client@example.com')
      const other = await createBusiness('other@example.com')
      const [past, missed] = [await client('post', '/bookings', { serviceId, startsAt: at('09:00') }).expect(201), await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)].map(({ body }) => body.data.id as number)
      const cancelled = (await client('post', '/bookings', { serviceId, startsAt: at('11:00') }).expect(201)).body.data
      await client('post', `/bookings/${cancelled.id}/cancel`).expect(200)
      await send('post', '/bookings', { serviceId, startsAt: at('11:00'), customer: WALK_IN }).expect(201)
      await other.send('post', '/bookings', { serviceId: other.serviceId, startsAt: at('11:00'), customer: { ...WALK_IN, firstName: 'Elsewhere', phone: '+21629999999' } }).expect(201)
      await db.query("update bookings set starts_at = now() - interval '2 days', ends_at = now() - interval '47 hours' where id = $1", [past])
      await db.query("update bookings set starts_at = now() - interval '1 day', ends_at = now() - interval '23 hours', came = false where id = $1", [missed])

      const path = `/businesses/mine/${businessId}/customers`
      const list = async (query = '') => (await staff('get', path + query).expect(200)).body.data as BusinessCustomerPage
      const page = await list()
      expect(businessCustomerPageSchema.strict().safeParse(page).success).toBe(true)
      // The visit of two days ago, not the later one they missed.
      expect(Date.now() - Date.parse(page.customers[0]!.lastVisitAt!)).toBeGreaterThan(47 * 3_600_000)
      expect(page).toMatchObject({ page: 1, total: 2, customers: [{ firstName: 'Ada', bookings: 2, noShows: 1 }, { ...WALK_IN, bookings: 1, noShows: 0, lastVisitAt: null }] })
      expect((await list('?search=walk%20in')).customers.map(({ firstName }) => firstName)).toEqual(['Walk'])
      expect((await list('?search=20123')).total).toBe(1)
      expect(await list('?search=%25')).toMatchObject({ customers: [], total: 0 })
      expect(await list('?page=2')).toMatchObject({ customers: [], total: 2 })
      const ada = page.customers[0]!.id
      expect((await staff('get', `/bookings?businessId=${businessId}&customerId=${ada}`).expect(200)).body.data.total).toBe(3)

      await other.send('get', path).expect(404)
      await client('get', path).expect(403)
      // Gone with their account, but not the walk-in, who never had one.
      await client('post', '/auth/delete-account', { password: PASSWORD }).expect(200)
      expect((await list()).customers.map(({ firstName }) => firstName)).toEqual(['Walk'])
    })
  })

  describe('at any time, for the business', () => {
    it('starts now for a walk-in, who may give no phone number', async () => {
      const { send, serviceId } = await createBusiness()
      const { phone: _, ...walkIn } = WALK_IN
      const now = new Date().toISOString()
      const booking = (await send('post', '/bookings', { serviceId, startsAt: now, customer: walkIn }).expect(201)).body.data as Booking
      expect(booking).toMatchObject({ status: 'confirmed', startsAt: now, customer: { ...walkIn, phone: null } })
      expect((await send('post', '/bookings', { serviceId, startsAt: new Date().toISOString(), customer: walkIn }).expect(409)).body.error.code).toBe('SLOT_TAKEN')
      await send('post', `/bookings/${booking.id}/cancel`).expect(200)
      const again = (await send('post', '/bookings', { serviceId, startsAt: new Date().toISOString(), customer: walkIn }).expect(201)).body.data as Booking
      expect(again.customer.id).not.toBe(booking.customer.id)
      expect((await send('post', '/bookings', { serviceId, startsAt: new Date(Date.now() - 120_000).toISOString() }).expect(400)).body.error.code).toBe('VALIDATION_FAILED')
    })

    it('starts between two quarters or while closed, even over midnight, but not while blocked', async () => {
      const { send, businessId, serviceId, ownerId } = await createBusiness()
      const book = async (startsAt: string, status = 201) => (await send('post', '/bookings', { serviceId, startsAt }).expect(status)).body.data as Booking
      expect(await book(at('09:07'))).toMatchObject({ isOutsideHours: false, startsAt: at('09:07') })
      await book(at('10:06'), 409)
      const late = await book(at('23:30'))
      expect(late).toMatchObject({ isOutsideHours: true, endsAt: `${fromMonday(1)}T00:30:00.000Z` })
      await book(`${fromMonday(1)}T00:15:00.000Z`, 409)
      await send('post', '/availability/blocked', { businessId, startsAt: at('14:00'), endsAt: at('15:00') }).expect(201)
      await book(at('14:30'), 409)

      // Chosen by the business, it isn't among those the hours affect; one it moves within them is like any other.
      const affected = async () => ((await send('get', `/availability/hours?businessId=${businessId}`).expect(200)).body.data.bookings as Booking[]).map(({ id }) => id)
      expect(await affected()).toEqual([])
      expect((await send('patch', `/bookings/${late.id}`, { staffId: ownerId }).expect(200)).body.data.isOutsideHours).toBe(true)
      expect((await send('patch', `/bookings/${late.id}`, { startsAt: at('11:00') }).expect(200)).body.data.isOutsideHours).toBe(false)
      await send('put', '/availability/hours', { businessId, hours: [] }).expect(200)
      expect(await affected()).toHaveLength(2)
    })
  })

  describe('limits of a client', () => {
    it('are 5 bookings to come in a business, even asked for at once', async () => {
      const { send, businessId, serviceId } = await createBusiness()
      const other = await createBusiness('other@example.com')
      await send('put', '/availability/hours', { businessId, hours: [{ weekday: 1, opensAt: '00:00', closesAt: '24:00' }] }).expect(200)
      const client = await createUser('client', 'client@example.com')
      const answers = await Promise.all(Array.from({ length: 8 }, (_, hour) => client('post', '/bookings', { serviceId, startsAt: at(`0${hour}:00`) })))
      expect(answers.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 201, 201, 201, 201, 409, 409, 409])
      expect(answers.find(({ status }) => status === 409)!.body.error.code).toBe('BOOKING_LIMIT_REACHED')
      await client('post', '/bookings', { serviceId: other.serviceId, startsAt: at('09:00') }).expect(201)
      const { phone } = (await client('get', '/auth/me').expect(200)).body.data
      await send('post', '/bookings', { serviceId, startsAt: at('12:00'), customer: { ...WALK_IN, phone } }).expect(201)

      const made = answers.filter(({ status }) => status === 201).map(({ body }) => body.data.id as number)
      await client('patch', `/bookings/${made[0]}`, { startsAt: at('15:00') }).expect(200)
      for (const id of made.slice(0, 2)) await client('post', `/bookings/${id}/cancel`).expect(200)
      await client('post', '/bookings', { serviceId, startsAt: at('16:00') }).expect(201)
    })

    it('are 90 days ahead, to book or to move', async () => {
      const { send, serviceId } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      const far = `${fromMonday(91)}T10:00:00.000Z`
      const refused = await client('post', '/bookings', { serviceId, startsAt: far }).expect(400)
      expect(refused.body.error).toMatchObject({ code: 'VALIDATION_FAILED', message: 'You can book up to 90 days ahead.' })
      const { id } = (await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data
      await client('patch', `/bookings/${id}`, { startsAt: far }).expect(400)
      await send('patch', `/bookings/${id}`, { startsAt: far }).expect(200)
      // The business chose that time: the customer can keep it.
      await client('patch', `/bookings/${id}`, { startsAt: far }).expect(200)
    })
  })

  describe('each business decides', () => {
    it('how long the break after a service is, which only other bookings wait for', async () => {
      const { send, serviceId, ownerId, free } = await createBusiness()
      const service = (await send('patch', `/services/${serviceId}`, { breakAfter: 20 }).expect(200)).body.data
      expect(service.breakAfter).toBe(20)
      await send('patch', `/services/${serviceId}`, { breakAfter: 241 }).expect(400)
      const client = await createUser('client', 'client@example.com')
      // The last one still fits: the break may run after closing.
      expect(Object.keys(await free()).at(-1)).toBe('11:00')
      const booking = (await client('post', '/bookings', { serviceId, startsAt: at('09:30') }).expect(201)).body.data as Booking
      expect(booking).toMatchObject({ startsAt: at('09:30'), endsAt: at('10:30') })
      expect(await free()).toEqual({ '11:00': [ownerId] })
      await client('post', '/bookings', { serviceId, startsAt: at('10:45') }).expect(409)
      await send('post', '/bookings', { serviceId, startsAt: at('10:45') }).expect(409)
      // Neither before it, if its own break would run into it.
      await send('post', '/bookings', { serviceId, startsAt: `${MONDAY}T08:20:00.000Z` }).expect(409)
      const next = (await send('post', '/bookings', { serviceId, startsAt: `${MONDAY}T10:50:00.000Z` }).expect(201)).body.data

      // Another length or break leaves what is booked as it is, even when someone is given it.
      await send('patch', `/services/${serviceId}`, { breakAfter: 60, duration: 90 }).expect(200)
      expect((await send('patch', `/bookings/${booking.id}`, { staffId: ownerId }).expect(200)).body.data).toMatchObject({ endsAt: at('10:30') })
      await db.query("update bookings set busy_until = ends_at + interval '30 minutes' where id = $1", [booking.id]).then(() => expect.unreachable(), (error: { constraint: string }) => expect(error.constraint).toBe('bookings_staff_busy_until_exclusion'))
      await send('post', `/bookings/${booking.id}/cancel`).expect(200)
      await send('post', `/bookings/${next.id}/cancel`).expect(200)
      await send('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)
    })

    it('how long a resource stays busy too', async () => {
      const { send, businessId } = await createBusiness()
      const [{ id: typeId }] = await db.query<[{ id: number }]>("insert into resource_types (name) values ('Table') returning id")
      await send('post', '/resources', { businessId, typeId, name: 'Table 1', capacity: 2 }).expect(201)
      const { id: serviceId } = (await send('post', '/services', { businessId, resourceTypeId: typeId, name: 'Dinner', duration: 60, breakAfter: 15, price: 0 }).expect(201)).body.data
      await send('post', '/bookings', { serviceId, startsAt: at('09:00') }).expect(201)
      await send('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(409)
      await send('post', '/bookings', { serviceId, startsAt: at('10:15') }).expect(201)
    })

    it('how early to cancel, how far ahead and how much to book', async () => {
      const { send, businessId, serviceId } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      const path = `/businesses/mine/${businessId}`
      const old = (await client('post', '/bookings', { serviceId, startsAt: at('09:00') }).expect(201)).body.data as Booking
      expect(old.changeNotice).toBe(2)
      for (const wrong of [{ changeNotice: 1 }, { changeNotice: 169 }, { maxDaysAhead: 0 }, { maxDaysAhead: 366 }, { maxUpcoming: 0 }, { maxUpcoming: 21 }]) await send('patch', path, wrong).expect(400)
      const rules = { changeNotice: 24, maxDaysAhead: 30, maxUpcoming: 2 }
      const { data } = (await send('patch', path, rules).expect(200)).body
      expect(businessSchema.strict().safeParse(data).success).toBe(true)
      expect(data).toMatchObject({ ...rules, autoConfirm: false })
      const profile = (await request(app.getHttpServer()).get(`/businesses/${data.slug}`).expect(200)).body.data
      expect(businessProfileSchema.strict().safeParse(profile).success).toBe(true)
      expect(profile).toMatchObject({ ...rules, autoConfirm: false })

      const far = `${fromMonday(28)}T10:00:00.000Z`
      expect((await client('post', '/bookings', { serviceId, startsAt: far }).expect(400)).body.error.message).toBe('You can book up to 30 days ahead.')
      expect((await client('get', `/availability?serviceId=${serviceId}&date=${far.slice(0, 10)}`).expect(200)).body.data.slots).toEqual([])
      const recent = (await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data as Booking
      expect(recent.changeNotice).toBe(24)
      expect((await client('post', '/bookings', { serviceId, startsAt: at('11:00') }).expect(409)).body.error.code).toBe('BOOKING_LIMIT_REACHED')

      // Each keeps the notice it was booked with.
      await db.query("update bookings set starts_at = now() + interval '5 hours' * id / id + (id - $1) * interval '2 hours', ends_at = now() + interval '6 hours' + (id - $1) * interval '2 hours', created_at = now() - interval '1 hour'", [old.id])
      expect((await client('post', `/bookings/${recent.id}/cancel`).expect(409)).body.error.message).toContain('less than 1 day')
      await client('post', `/bookings/${old.id}/cancel`).expect(200)
      await send('post', `/bookings/${recent.id}/cancel`).expect(200)
    })

    it('whether bookings are confirmed at once', async () => {
      const { send, businessId, serviceId } = await createBusiness()
      await send('patch', `/businesses/mine/${businessId}`, { autoConfirm: true }).expect(200)
      const client = await createUser('client', 'client@example.com')
      mailbox.sent = []
      const booking = (await client('post', '/bookings', { serviceId, startsAt: at('09:00') }).expect(201)).body.data as Booking
      expect(booking.status).toBe('confirmed')
      expect((await client('patch', `/bookings/${booking.id}`, { startsAt: at('10:00') }).expect(200)).body.data.status).toBe('confirmed')
      await app.get(BookingsTasks).sendConfirmations()
      await app.get(BookingsTasks).remindBusinesses()
      expect(mailbox.sent.map(({ to, subject }) => `${to} ${subject}`)).toEqual(['client@example.com Booking confirmed: Salon'])
    })

    it('who can no longer book there', async () => {
      const { send, businessId, serviceId, hire } = await createBusiness()
      const [manager, staff] = [await signIn((await hire('grace', 'manager')).email), await signIn((await hire('alan')).email)]
      const other = await createBusiness('other@example.com')
      const client = await createUser('client', 'client@example.com')
      const booking = (await client('post', '/bookings', { serviceId, startsAt: at('09:00') }).expect(201)).body.data as Booking
      const path = `/businesses/mine/${businessId}/customers/${booking.customer.id}`
      await staff('post', `${path}/block`).expect(403)
      await client('post', `${path}/block`).expect(403)
      await other.send('post', `${path}/block`).expect(404)
      await send('post', `/businesses/mine/${businessId}/customers/2000000000/block`).expect(404)
      for (let time = 0; time < 2; time++) {
        const blocked = (await manager('post', `${path}/block`).expect(200)).body.data as BusinessCustomer
        expect(businessCustomerSchema.strict().safeParse(blocked).success).toBe(true)
        expect(blocked).toMatchObject({ id: booking.customer.id, isBlocked: true })
      }
      expect((await staff('get', `/businesses/mine/${businessId}/customers`).expect(200)).body.data.customers).toMatchObject([{ isBlocked: true }])

      expect((await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(403)).body.error.code).toBe('CUSTOMER_BLOCKED')
      await client('patch', `/bookings/${booking.id}`, { startsAt: at('10:00') }).expect(403)
      await client('post', '/bookings', { serviceId: other.serviceId, startsAt: at('10:00') }).expect(201)
      await send('post', '/bookings', { serviceId, startsAt: at('10:00'), customer: { ...WALK_IN, phone: booking.customer.phone } }).expect(201)
      await client('post', `/bookings/${booking.id}/cancel`).expect(200)

      expect((await send('post', `${path}/unblock`).expect(200)).body.data.isBlocked).toBe(false)
      await client('post', '/bookings', { serviceId, startsAt: at('09:00') }).expect(201)
    })

    it('that someone without an account can no longer book, once they have one', async () => {
      const { send, businessId, serviceId } = await createBusiness()
      const { customer } = (await send('post', '/bookings', { serviceId, startsAt: at('09:00'), customer: WALK_IN }).expect(201)).body.data as Booking
      await send('post', `/businesses/mine/${businessId}/customers/${customer.id}/block`).expect(200)
      const client = await signUp('real@example.com', WALK_IN.phone)
      await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(403)
      expect((await send('get', `/businesses/mine/${businessId}/customers`).expect(200)).body.data.customers).toMatchObject([{ firstName: 'Real', isBlocked: true }])
    })

    it('when to pause: hidden from clients, with its bookings kept', async () => {
      const { send, businessId, serviceId, hire } = await createBusiness()
      const staff = await signIn((await hire('grace', 'manager')).email)
      const client = await createUser('client', 'client@example.com')
      const booking = (await client('post', '/bookings', { serviceId, startsAt: at('09:00') }).expect(201)).body.data as Booking
      const path = `/businesses/mine/${businessId}`
      await staff('post', `${path}/pause`).expect(403)
      await (await createUser('owner', 'eve@example.com'))('post', `${path}/pause`).expect(404)
      const paused = (await send('post', `${path}/pause`).expect(200)).body.data as BusinessWithBookings
      expect(businessWithBookingsSchema.strict().safeParse(paused).success).toBe(true)
      expect(paused.bookings.map(({ id }) => id)).toEqual([booking.id])
      expect((await send('post', `${path}/pause`).expect(200)).body.data.pausedAt).toBe(paused.pausedAt!)

      const visitor = request(app.getHttpServer())
      expect((await visitor.get('/businesses').expect(200)).body.data.total).toBe(0)
      await visitor.get(`/businesses/${paused.slug}`).expect(404)
      await client('get', `/availability?serviceId=${serviceId}&date=${MONDAY}`).expect(404)
      expect((await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(404)).body.error.message).toBe("This business doesn't take bookings at the moment.")
      await client('patch', `/bookings/${booking.id}`, { startsAt: at('10:00') }).expect(404)
      expect((await client('get', '/bookings').expect(200)).body.data.total).toBe(1)
      await staff('post', `/bookings/${booking.id}/confirm`).expect(200)
      await client('post', `/bookings/${booking.id}/cancel`).expect(200)

      const resumed = (await send('post', `${path}/resume`).expect(200)).body.data
      expect(businessSchema.strict().safeParse(resumed).success).toBe(true)
      expect(resumed.pausedAt).toBeNull()
      await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)
    })

    it('to be deleted after 30 days paused, once warned and without bookings to come', async () => {
      const { send, businessId, serviceId, ownerId, hire } = await createBusiness()
      const grace = await hire('grace')
      const staff = await signIn(grace.email)
      await db.query("update users set plan = 'enterprise' where email = 'owner@example.com'")
      const { id: otherId } = (await send('post', '/businesses', { name: 'Spa', timezone: 'UTC' }).expect(201)).body.data
      await send('post', '/availability/blocked', { businessId, staffId: ownerId, startsAt: at('09:00'), endsAt: at('10:00') }).expect(201)
      const client = await createUser('client', 'client@example.com')
      const booking = (await client('post', '/bookings', { serviceId, startsAt: at('11:00') }).expect(201)).body.data as Booking
      await send('post', `/businesses/mine/${businessId}/pause`).expect(200)
      const pausedFor = (days: number) => db.query("update businesses set paused_at = now() - $1 * interval '1 day' where id = $2", [days, businessId])
      const run = async () => {
        mailbox.sent = []
        // Twice at once, as two instances would.
        await Promise.all([app.get(BusinessesTasks).warnOwners(), app.get(BusinessesTasks).warnOwners()])
        await app.get(BusinessesTasks).deletePaused()
        return mailbox.sent.map(({ to, subject }) => `${to} ${subject}`)
      }
      const warning = ['owner@example.com Your business will be deleted: Salon']
      const names = async () => ((await send('get', '/businesses/mine').expect(200)).body.data as { name: string }[]).map(({ name }) => name)

      await pausedFor(22)
      expect(await run()).toEqual([])
      await pausedFor(23.1)
      expect(await run()).toEqual(warning)
      expect(await run()).toEqual([])
      // Resuming starts it all again.
      await send('post', `/businesses/mine/${businessId}/resume`).expect(200)
      await send('post', `/businesses/mine/${businessId}/pause`).expect(200)
      expect(await run()).toEqual([])

      // Never without a warning a day before, even if the API was stopped until then.
      await pausedFor(31)
      expect(await run()).toEqual(warning)
      expect(await names()).toEqual(['Salon', 'Spa'])
      await db.query("update businesses set deletion_email_sent_at = now() - interval '25 hours' where id = $1", [businessId])
      expect(await run()).toEqual([])
      expect(await names()).toEqual(['Salon', 'Spa'])
      await db.query("update bookings set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 hour'")
      expect(await run()).toEqual([])
      expect(await names()).toEqual(['Spa'])

      await staff('get', '/auth/me').expect(401)
      expect((await client('get', '/bookings').expect(200)).body.data.bookings).toMatchObject([{ id: booking.id, business: { name: 'Salon' } }])
      // The owner's own time was blocked everywhere: it still is.
      expect((await send('get', `/availability/blocked?businessId=${otherId}`).expect(200)).body.data).toMatchObject([{ startsAt: at('09:00') }])
      expect((await send('post', '/businesses', { name: 'Salon' }).expect(201)).body.data.slug).toBe('salon')
    })
  })

  describe('notes and reasons', () => {
    it('are kept with the booking, and go with the account of who wrote them', async () => {
      const { send, businessId, serviceId } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      const book = async (time: string, note?: string) => (await client('post', '/bookings', { serviceId, startsAt: at(time), note }).expect(201)).body.data as Booking
      const [first, second] = [await book('09:00', ' Allergic to ammonia. '), await book('10:00')]
      expect([first.note, second.note]).toEqual(['Allergic to ammonia.', null])
      await client('post', '/bookings', { serviceId, startsAt: at('11:00'), note: 'x'.repeat(501) }).expect(400)

      mailbox.sent = []
      const cancelled = (await send('post', `/bookings/${first.id}/cancel`, { reason: 'Grace is ill.' }).expect(200)).body.data as Booking
      expect(bookingSchema.strict().safeParse(cancelled).success).toBe(true)
      expect(cancelled).toMatchObject({ status: 'cancelled', cancelledBy: 'business', cancelReason: 'Grace is ill.' })
      await Bun.sleep(200)
      expect(mailbox.sent.map(({ text }) => text.includes('Their reason: Grace is ill.'))).toEqual([true])
      await client('post', `/bookings/${second.id}/cancel`, { reason: '', why: 1 }).expect(400)
      expect((await client('post', `/bookings/${second.id}/cancel`, { reason: 'Moving away.' }).expect(200)).body.data).toMatchObject({ cancelledBy: 'customer', cancelReason: 'Moving away.' })
      const third = await book('11:00')
      expect((await client('post', `/bookings/${third.id}/cancel`).expect(200)).body.data).toMatchObject({ cancelledBy: 'customer', cancelReason: null })

      await client('post', '/auth/delete-account', { password: PASSWORD }).expect(200)
      const left = (await send('get', `/bookings?businessId=${businessId}`).expect(200)).body.data.bookings as Booking[]
      expect(left.map(({ note, cancelReason }) => [note, cancelReason])).toEqual([[null, 'Grace is ill.'], [null, null], [null, null]])
    })
  })

  describe('attendance', () => {
    it('is said by the business once it has started, and a no-show frees the time', async () => {
      const { send, serviceId } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      const { id } = (await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data
      const say = async (came: unknown, status = 200) => (await send('post', `/bookings/${id}/attendance`, { came }).expect(status)).body
      await say(false, 409)
      await db.query("update bookings set starts_at = now() - interval '10 minutes', ends_at = now() + interval '50 minutes', confirmed_at = now() - interval '10 minutes' where id = $1", [id])
      await client('post', `/bookings/${id}/attendance`, { came: true }).expect(403)
      await say('no', 400)
      expect((await say(true)).data.status).toBe('completed')
      await send('post', '/bookings', { serviceId, startsAt: new Date().toISOString() }).expect(409)
      const missed = (await say(false)).data
      expect(bookingSchema.strict().safeParse(missed).success).toBe(true)
      expect(missed.status).toBe('no_show')
      expect((await client('get', '/bookings').expect(200)).body.data.bookings[0].status).toBe('no_show')
      await send('post', `/bookings/${id}/cancel`).expect(409)

      // Someone else gets the time: too late to say they came.
      const walkIn = (await send('post', '/bookings', { serviceId, startsAt: new Date().toISOString() }).expect(201)).body.data
      expect((await say(true, 409)).error.code).toBe('SLOT_TAKEN')
      await send('post', `/bookings/${walkIn.id}/cancel`).expect(200)
      expect((await say(true)).data.status).toBe('completed')
    })

    it('is taken for granted once it is over, unless cancelled', async () => {
      const { send, serviceId } = await createBusiness()
      const [{ id }, cancelled] = [(await send('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data, (await send('post', '/bookings', { serviceId, startsAt: at('11:00') }).expect(201)).body.data]
      await send('post', `/bookings/${cancelled.id}/cancel`).expect(200)
      await db.query("update bookings set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 hour'")
      const statuses = Object.fromEntries(((await send('get', `/bookings`).expect(200)).body.data.bookings as Booking[]).map((booking) => [booking.id, booking.status]))
      expect(statuses).toEqual({ [id]: 'completed', [cancelled.id]: 'cancelled' })
      await send('post', `/bookings/${cancelled.id}/attendance`, { came: false }).expect(409)
      expect((await send('post', `/bookings/${id}/attendance`, { came: false }).expect(200)).body.data.status).toBe('no_show')
    })
  })

  describe('past bookings', () => {
    /**
     * Makes every booking a year old.
     */
    const pass = () => db.query("update bookings set starts_at = now() - interval '1 year', ends_at = now() - interval '1 year' + interval '1 hour', confirmed_at = now() - interval '1 year'")

    /**
     * Creates a business where Grace cuts hair, and a client who booked her.
     *
     * @returns The business, Grace's place, `client`, which sends as the client, and the booking.
     */
    const createBooked = async () => {
      const business = await createBusiness()
      const grace = await business.hire('grace')
      await business.send('patch', `/services/${business.serviceId}`, { staffIds: [grace.id], price: 25_000 }).expect(200)
      const client = await createUser('client', 'client@example.com')
      const booking = (await client('post', '/bookings', { serviceId: business.serviceId, startsAt: at('10:00') }).expect(201)).body.data as Booking
      return { ...business, grace, client, booking }
    }

    it('keep the price they were made at, even moved', async () => {
      const { send, serviceId, client, booking } = await createBooked()
      expect(booking).toMatchObject({ price: 25_000, currency: 'TND' })
      await send('patch', `/services/${serviceId}`, { price: 40_000 }).expect(200)
      expect((await client('patch', `/bookings/${booking.id}`, { startsAt: at('11:00') }).expect(200)).body.data).toMatchObject({ price: 25_000, startsAt: at('11:00') })
      expect((await client('post', '/bookings', { serviceId, startsAt: at('09:00') }).expect(201)).body.data.price).toBe(40_000)
    })

    it('survive their staff member and service, which are gone everywhere else', async () => {
      const { send, businessId, serviceId, grace, client, booking, hire, free } = await createBooked()
      await pass()
      await send('post', '/availability/blocked', { businessId, staffId: grace.id, startsAt: MONDAY, endsAt: MONDAY }).expect(201)
      await send('delete', `/staff/${grace.id}`).expect(200)
      expect((await send('get', `/staff?businessId=${businessId}`).expect(200)).body.data).toHaveLength(1)
      expect((await send('get', `/availability/blocked?businessId=${businessId}`).expect(200)).body.data).toEqual([])
      expect((await send('get', `/services/${serviceId}`).expect(200)).body.data.staffIds).toEqual([])
      expect(await free()).toEqual({})
      await send('delete', `/staff/${grace.id}`).expect(404)
      await request(app.getHttpServer()).post('/auth/login').send({ email: grace.email, password: PASSWORD }).expect(401)
      const again = await hire('grace')
      await send('patch', `/services/${serviceId}`, { staffIds: [again.id] }).expect(200)

      await send('delete', `/services/${serviceId}`).expect(200)
      await send('get', `/services/${serviceId}`).expect(404)
      expect((await send('get', `/services?businessId=${businessId}`).expect(200)).body.data).toEqual([])
      await client('get', `/availability?serviceId=${serviceId}&date=${MONDAY}`).expect(404)
      await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(404)

      const kept = { id: booking.id, price: 25_000, service: { id: serviceId, name: 'Haircut' }, staff: { id: grace.id, firstName: 'Grace', lastName: 'Hopper' } }
      for (const list of [client('get', '/bookings'), send('get', `/bookings?businessId=${businessId}`)]) {
        const { data } = (await list.expect(200)).body
        expect(data).toMatchObject({ total: 1, bookings: [kept] })
        expect(bookingSchema.strict().safeParse(data.bookings[0]).success).toBe(true)
      }
    })

    it('survive their resource, whose name is free again', async () => {
      const { send, businessId, client } = await createBooked()
      const [{ id: typeId }] = await db.query<[{ id: number }]>("insert into resource_types (name) values ('Table') returning id")
      const table = { businessId, typeId, name: 'Table 1', capacity: 2 }
      const { id: tableId } = (await send('post', '/resources', table).expect(201)).body.data
      const { id: serviceId } = (await send('post', '/services', { businessId, resourceTypeId: typeId, name: 'Dinner', duration: 60, price: 0 }).expect(201)).body.data
      await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)
      await pass()
      await send('delete', `/resources/${tableId}`).expect(200)
      await send('delete', `/services/${serviceId}`).expect(200)
      await send('post', '/resources', table).expect(201)
      await send('post', '/resources', table).expect(409)
      const bookings = (await client('get', '/bookings').expect(200)).body.data.bookings as Booking[]
      expect(bookings.map(({ resource }) => resource)).toContainEqual({ id: tableId, name: 'Table 1', type: 'Table' })
      const admin = await createUser('admin', 'admin@example.com')
      await admin('delete', `/resources/types/${typeId}`).expect(409)
    })

    it("survive their customer's account, without anything personal", async () => {
      const { send, businessId, client, booking } = await createBooked()
      const quit = (status: number) => client('post', '/auth/delete-account', { password: PASSWORD }).expect(status)
      await quit(409)
      await pass()
      await quit(200)
      await client('get', '/auth/me').expect(401)
      expect((await send('get', `/bookings?businessId=${businessId}`).expect(200)).body.data.bookings).toMatchObject([{ id: booking.id, customer: { firstName: 'Deleted', lastName: 'account', phone: null } }])
      expect(await db.query('select email, phone, password, google_id, avatar_url, is_active from users where id = $1', [booking.customer.id])).toEqual([{ email: null, phone: null, password: null, google_id: null, avatar_url: null, is_active: false }])
      const back = await signUp('client@example.com', booking.customer.phone!)
      expect((await back('get', '/bookings').expect(200)).body.data.bookings).toEqual([])
    })

    it("survive the business, which goes with its owner's account, unless bookings are to come", async () => {
      const { send, businessId, serviceId, grace, client, booking } = await createBooked()
      const staff = await signIn(grace.email)
      const quit = (status: number) => send('post', '/auth/delete-account', { password: PASSWORD }).expect(status)
      await quit(409)
      await pass()
      await quit(200)
      await staff('get', '/auth/me').expect(401)
      expect((await client('get', '/bookings').expect(200)).body.data.bookings).toMatchObject([{ id: booking.id, business: { id: businessId, name: 'Salon' }, staff: { firstName: 'Grace' } }])
      await client('get', `/availability?serviceId=${serviceId}&date=${MONDAY}`).expect(404)
      const again = await createUser('owner', 'owner@example.com')
      expect((await again('get', '/businesses/mine').expect(200)).body.data).toEqual([])
      expect((await again('post', '/businesses', { name: 'Salon', timezone: 'UTC' }).expect(201)).body.data.slug).toBe('salon')
    })

    it('cancel what a deleted staff member had booked for themselves', async () => {
      const { hire, send, businessId, serviceId } = await createBooked()
      const alan = await hire('alan')
      const { id } = (await (await signIn(alan.email))('post', '/bookings', { serviceId, startsAt: at('11:00') }).expect(201)).body.data
      await send('delete', `/staff/${alan.id}`).expect(200)
      const bookings = (await send('get', `/bookings?businessId=${businessId}`).expect(200)).body.data.bookings as Booking[]
      expect(bookings.find((booking) => booking.id === id)).toMatchObject({ status: 'cancelled', customer: { firstName: 'Grace' } })
    })
  })

  describe('affected by a change', () => {
    /**
     * Creates a business where the owner and Grace both cut hair, each booked at 10:00.
     *
     * @returns The business, Grace's place, and the ids of both bookings: `mine` is the owner's.
     */
    const createBooked = async () => {
      const business = await createBusiness()
      const { send, serviceId, ownerId, hire } = business
      const grace = await hire('grace')
      await send('patch', `/services/${serviceId}`, { staffIds: [ownerId, grace.id] }).expect(200)
      const book = async (data: object) => (await send('post', '/bookings', { serviceId, startsAt: at('10:00'), ...data }).expect(201)).body.data.id as number
      return { ...business, grace, book, mine: await book({ staffId: ownerId }), hers: await book({ staffId: grace.id }) }
    }

    const ids = ({ bookings }: { bookings: Booking[] }) => bookings.map(({ id }) => id)

    it('are shown when the opening hours change, until they are moved', async () => {
      const { send, businessId, mine, hers } = await createBooked()
      const set = async (...hours: [number, string, string][]) => (await send('put', '/availability/hours', { businessId, hours: hours.map(([weekday, opensAt, closesAt]) => ({ weekday, opensAt, closesAt })) }).expect(200)).body.data
      expect(ids(await set([1, '09:00', '10:30'], [1, '10:30', '12:00']))).toEqual([])
      expect(ids(await set([1, '09:00', '10:30']))).toEqual([mine, hers])
      expect(ids(await set([2, '09:00', '12:00']))).toEqual([mine, hers])
      const answer = await set([1, '10:30', '14:00'])
      expect(openingHoursSchema.strict().safeParse(answer).success).toBe(true)
      expect(ids(answer)).toEqual([mine, hers])
      await send('patch', `/bookings/${mine}`, { startsAt: at('12:30') }).expect(200)
      const read = async () => (await send('get', `/availability/hours?businessId=${businessId}`).expect(200)).body.data
      expect(ids(await read())).toEqual([hers])
      await send('post', `/bookings/${hers}/cancel`).expect(200)
      expect(ids(await read())).toEqual([])
    })

    it('are shown when someone is deactivated', async () => {
      const { send, ownerId, grace, hers } = await createBooked()
      const deactivate = async () => (await send('post', `/staff/${grace.id}/deactivate`).expect(200)).body.data
      const answer = await deactivate()
      expect(staffWithBookingsSchema.strict().safeParse(answer).success).toBe(true)
      expect(ids(answer)).toEqual([hers])
      await send('patch', `/bookings/${hers}`, { staffId: ownerId, startsAt: at('11:00') }).expect(200)
      expect(ids(await deactivate())).toEqual([])
      expect((await send('post', `/staff/${grace.id}/reactivate`).expect(200)).body.data).toEqual(grace)
    })

    it('are shown when someone no longer performs the service, and those nobody has taken go to someone who does', async () => {
      const { send, serviceId, ownerId, grace, hers, mine, book } = await createBooked()
      const waiting = await book({ startsAt: at('11:00') })
      const holder = async () => (await db.query<{ staff_id: number }[]>('select staff_id from bookings where id = $1', [waiting]))[0]!.staff_id
      const give = async (...staffIds: number[]) => (await send('patch', `/services/${serviceId}`, { staffIds }).expect(200)).body.data
      const answer = await give(ownerId)
      expect(serviceWithBookingsSchema.strict().safeParse(answer).success).toBe(true)
      expect(ids(answer)).toEqual([hers])
      expect(await holder()).toBe(ownerId)
      expect(ids(await give(grace.id))).toEqual([mine])
      expect(await holder()).toBe(grace.id)

      // Nobody else is free then: it's shown too, still waiting.
      await send('patch', `/bookings/${mine}`, { staffId: grace.id, startsAt: at('09:00') }).expect(200)
      await give(ownerId, grace.id)
      await book({ staffId: ownerId, startsAt: at('11:00') })
      expect(ids(await give(ownerId))).toEqual([mine, hers, waiting])
    })

    it('leave whoever an admin deactivates, if nobody has taken them', async () => {
      const { ownerId, grace, book } = await createBooked()
      const waiting = await book({ startsAt: at('11:00') })
      await db.query('update bookings set staff_id = $1 where id = $2', [grace.id, waiting])
      const admin = await createUser('admin', 'admin@example.com')
      await admin('post', `/users/${grace.userId}/deactivate`).expect(200)
      expect(await db.query('select staff_id from bookings where id = $1', [waiting])).toEqual([{ staff_id: ownerId }])
    })

    it("are shown in all of an owner's businesses, to the owner only, whose own time is blocked in each", async () => {
      const { send, businessId, serviceId, ownerId, free, hire, mine } = await createBooked()
      await db.query("update users set plan = 'enterprise'")
      const second = (await send('post', '/businesses', { name: 'Second', timezone: 'Africa/Lagos' }).expect(201)).body.data.id as number
      const { id: massage, staffIds } = (await send('post', '/services', { businessId: second, name: 'Massage', duration: 60, price: 0 }).expect(201)).body.data
      await send('put', '/availability/hours', { businessId: second, hours: [{ weekday: 1, opensAt: '10:00', closesAt: '13:00' }] }).expect(200)
      const elsewhere = (await send('post', '/bookings', { serviceId: massage, startsAt: at('09:00') }).expect(201)).body.data.id

      // Weekly from the week before: each week keeps its hour where it was blocked.
      const block = (await send('post', '/availability/blocked', { businessId, staffId: ownerId, startsAt: fromMonday(-7), endsAt: fromMonday(-7), weekly: true }).expect(201)).body.data as BlockedTime
      expect(ids(block)).toEqual([elsewhere, mine])
      expect(await free(massage)).toEqual({})
      const manager = await signIn((await hire('boss', 'manager')).email)
      const [seen] = (await manager('get', `/availability/blocked?businessId=${businessId}`).expect(200)).body.data as BlockedTime[]
      expect(ids(seen!)).toEqual([mine])
      await send('delete', `/availability/blocked/${block.id}`).expect(200)
      expect(Object.keys(await free(massage))).toEqual(['11:00'])

      // Closing one business, or a colleague's time, changes nothing in the other.
      await send('post', '/availability/blocked', { businessId, startsAt: MONDAY, endsAt: MONDAY }).expect(201)
      expect(await free(massage)).toEqual({ '11:00': staffIds })
      expect(await free(serviceId)).toEqual({})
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
      expect((await staff('get', `/bookings?businessId=${businessId}`).expect(200)).body.data.bookings).toHaveLength(2)
      await staff('post', `/bookings/${first.id}/confirm`).expect(200)
    })

    it('are given once each to those who ask at once, whatever the staff does', async () => {
      const { send, serviceId, businessId, ownerId, dinner } = await createRestaurant()
      await send('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)
      await send('post', '/availability/blocked', { businessId, staffId: ownerId, startsAt: MONDAY, endsAt: MONDAY }).expect(201)
      const answers = await Promise.all(Array.from({ length: 10 }, () => send('post', '/bookings', { serviceId: dinner, startsAt: at('10:00'), guests: 2 })))
      expect(answers.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 201, ...Array(8).fill(409)])
      const copy = await db.query('insert into bookings (business_id, service_id, resource_id, guests, customer_id, price, currency, starts_at, ends_at, confirmed_at) select business_id, service_id, resource_id, guests, customer_id, price, currency, starts_at, ends_at, confirmed_at from bookings where resource_id is not null limit 1').then(() => '', (error: Error) => error.message)
      expect(copy).toContain('bookings_resource_busy_until_exclusion')
    })

    it('can be blocked, one by one, with their bookings shown', async () => {
      const { send, businessId, dinner, big, small, times, hire, ownerId, client } = await createRestaurant()
      const taken = (await client('post', '/bookings', { serviceId: dinner, startsAt: at('10:00'), guests: 4 }).expect(201)).body.data as Booking
      const other = (await client('post', '/bookings', { serviceId: dinner, startsAt: at('10:00'), guests: 2 }).expect(201)).body.data as Booking
      expect([taken.resource!.id, other.resource!.id]).toEqual([big.id, small.id])
      const time = { businessId, resourceId: big.id, startsAt: MONDAY, endsAt: MONDAY }
      const block = (await send('post', '/availability/blocked', time).expect(201)).body.data as BlockedTime
      expect(blockedTimeSchema.strict().safeParse(block).success).toBe(true)
      expect(block).toMatchObject({ staffId: null, resourceId: big.id })
      expect(block.bookings.map(({ id }) => id)).toEqual([taken.id])
      expect(await times('&guests=4')).toEqual([])
      expect(await times('&guests=2')).toEqual(['09:00', '11:00'])

      // The people of the business are as free as before, and weeks later so is the table.
      expect((await send('get', `/availability?serviceId=${dinner}&date=${fromMonday(7)}&guests=4`).expect(200)).body.data.slots).toHaveLength(9)
      await send('post', '/availability/blocked', { ...time, staffId: ownerId }).expect(400)
      const staff = await signIn((await hire('grace')).email)
      await staff('post', '/availability/blocked', time).expect(403)
      await staff('delete', `/availability/blocked/${block.id}`).expect(403)
      const bob = await createBusiness('bob@example.com')
      await bob.send('post', '/availability/blocked', { ...time, businessId: bob.businessId }).expect(404)

      await send('delete', `/availability/blocked/${block.id}`).expect(200)
      expect(await times('&guests=4')).toEqual(['09:00', '11:00'])
      await send('post', '/availability/blocked', time).expect(201)
      await send('post', `/bookings/${taken.id}/cancel`).expect(200)
      await send('delete', `/resources/${big.id}`).expect(200)
      expect((await send('get', `/availability/blocked?businessId=${businessId}`).expect(200)).body.data).toEqual([])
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

  describe('a person and a resource', () => {
    /**
     * Creates a spa with two masseurs, two rooms for 1 and 3, and an hour-long massage that takes one of each.
     *
     * @returns The business, the masseurs, the rooms, the id of the massage, a client, and `massages`, who is free when.
     */
    const createSpa = async () => {
      const business = await createBusiness()
      const { send, businessId, hire, free } = business
      const typeId = (await db.query<{ id: number }[]>("insert into resource_types (name) values ('Room') returning id"))[0]!.id
      const room = async (name: string, capacity: number) => (await send('post', '/resources', { businessId, typeId, name, capacity }).expect(201)).body.data as Resource
      const [small, big] = [await room('Small', 1), await room('Big', 3)]
      const [grace, alan] = [await hire('grace'), await hire('alan')]
      const massage: number = (await send('post', '/services', { businessId, resourceTypeId: typeId, name: 'Massage', duration: 60, price: 0, staffIds: [grace.id, alan.id] }).expect(201)).body.data.id
      return { ...business, small, big, grace, alan, massage, massages: () => free(massage), client: await createUser('client', 'client@example.com') }
    }

    it('are both taken, and both must be free', async () => {
      const { send, businessId, serviceId, small, big, grace, alan, massage, massages, client } = await createSpa()
      const first = (await client('post', '/bookings', { serviceId: massage, startsAt: at('10:00'), staffId: grace.id }).expect(201)).body.data as Booking
      expect(bookingSchema.strict().safeParse(first).success).toBe(true)
      expect(first).toMatchObject({ staff: { id: grace.id }, resource: { id: small.id }, guests: 1 })
      expect((await massages())['10:00']).toEqual([alan.id])
      // Someone is free, but not a room.
      const block = (await send('post', '/availability/blocked', { businessId, resourceId: big.id, startsAt: at('10:00'), endsAt: at('11:00') }).expect(201)).body.data
      expect(await massages()).toEqual({ '09:00': [grace.id, alan.id], '11:00': [grace.id, alan.id] })
      for (const who of [client, send]) expect((await who('post', '/bookings', { serviceId: massage, startsAt: at('10:00') }).expect(409)).body.error.code).toBe('SLOT_TAKEN')
      await send('delete', `/availability/blocked/${block.id}`).expect(200)
      // A room is free, but not the person.
      await client('post', '/bookings', { serviceId: massage, startsAt: at('10:00'), staffId: grace.id }).expect(409)
      expect((await client('post', '/bookings', { serviceId: massage, startsAt: at('10:00'), guests: 2 }).expect(201)).body.data).toMatchObject({ staff: null, resource: { id: big.id }, guests: 2 })
      expect((await massages())['10:00']).toBeUndefined()
      // The others are as free as before.
      await send('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)
    })

    it('are never promised more than there are, asked for all at once', async () => {
      const { send, businessId, massage, hire, grace, alan } = await createSpa()
      const more = [await hire('mary'), await hire('ada')]
      await send('patch', `/services/${massage}`, { staffIds: [grace, alan, ...more].map(({ id }) => id) }).expect(200)
      const answers = await Promise.all(Array.from({ length: 8 }, () => send('post', '/bookings', { serviceId: massage, startsAt: at('10:00') })))
      expect(answers.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 201, ...Array(6).fill(409)])
      const taken = await db.query<{ people: number; rooms: number }[]>('select count(distinct staff_id)::int people, count(distinct resource_id)::int rooms from bookings where business_id = $1', [businessId])
      expect(taken).toEqual([{ people: 2, rooms: 2 }])
    })

    it('keep the room when someone takes it, and find another for more guests or if it is blocked', async () => {
      const { send, businessId, small, big, grace, alan, massage, client } = await createSpa()
      const book = async () => (await client('post', '/bookings', { serviceId: massage, startsAt: at('10:00') }).expect(201)).body.data as Booking
      const [first, second] = [await book(), await book()]
      expect([first.resource!.id, second.resource!.id]).toEqual([small.id, big.id])
      await client('post', `/bookings/${first.id}/cancel`).expect(200)
      const change = async (data: object, status = 200) => (await send('patch', `/bookings/${second.id}`, data).expect(status)).body.data as Booking
      // The smaller room is free again, but nobody asked to move.
      expect(await change({ staffId: alan.id })).toMatchObject({ staff: { id: alan.id }, resource: { id: big.id } })
      expect(await change({ startsAt: at('11:00') })).toMatchObject({ staff: { id: alan.id }, resource: { id: small.id } })
      expect(await change({ guests: 2 })).toMatchObject({ staff: { id: alan.id }, resource: { id: big.id } })
      expect(await change({ guests: 1, resourceId: small.id })).toMatchObject({ resource: { id: small.id } })
      const block = (await send('post', '/availability/blocked', { businessId, resourceId: small.id, startsAt: MONDAY, endsAt: MONDAY }).expect(201)).body.data as BlockedTime
      expect(block.bookings.map(({ id }) => id)).toEqual([second.id])
      expect(await change({ staffId: grace.id })).toMatchObject({ staff: { id: grace.id }, resource: { id: big.id } })
      await change({ guests: 4 }, 409)
    })

    it('go to someone else in the same room, and are not booked once nobody performs it', async () => {
      const { send, businessId, grace, alan, massage, massages } = await createSpa()
      const { id, resource } = (await send('post', '/bookings', { serviceId: massage, startsAt: at('10:00') }).expect(201)).body.data as Booking
      const read = async () => (await db.query<{ staff_id: number; resource_id: number }[]>('select staff_id, resource_id from bookings where id = $1', [id]))[0]!
      const held = (await read()).staff_id
      const other = held === grace.id ? alan.id : grace.id
      await send('post', '/availability/blocked', { businessId, staffId: held, startsAt: MONDAY, endsAt: MONDAY }).expect(201)
      expect(await read()).toEqual({ staff_id: other, resource_id: resource!.id })
      expect((await send('patch', `/services/${massage}`, { staffIds: [held] }).expect(200)).body.data.bookings.map((booking: Booking) => booking.id)).toEqual([id])

      await send('post', `/bookings/${id}/cancel`).expect(200)
      await send('delete', `/staff/${held}`).expect(200)
      expect(await massages()).toEqual({})
      await send('post', '/bookings', { serviceId: massage, startsAt: at('10:00') }).expect(409)
    })
  })

  describe('the last two hours', () => {
    it('are for the business only to change or cancel', async () => {
      const { send, serviceId } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      const { id } = (await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data
      const startIn = (minutes: number) => db.query('update bookings set starts_at = now() + $1 * interval \'1 minute\', ends_at = now() + ($1 + 60) * interval \'1 minute\' where id = $2', [minutes, id])
      const bookedAgo = (minutes: number) => db.query("update bookings set created_at = now() - $1 * interval '1 minute' where id = $2", [minutes, id])
      await bookedAgo(11)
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

    it('let the customer cancel what they just booked, but not move it', async () => {
      const { serviceId } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      const { id } = (await client('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data
      const set = (startsIn: number, bookedAgo: number) => db.query("update bookings set starts_at = now() + $1 * interval '1 minute', ends_at = now() + ($1 + 60) * interval '1 minute', created_at = now() - $2 * interval '1 minute' where id = $3", [startsIn, bookedAgo, id])
      await set(30, 9)
      await client('patch', `/bookings/${id}`, { startsAt: at('11:00') }).expect(409)
      await set(30, 10)
      await client('post', `/bookings/${id}/cancel`).expect(409)
      await set(-1, 1)
      await client('post', `/bookings/${id}/cancel`).expect(409)
      await set(30, 9)
      expect((await client('post', `/bookings/${id}/cancel`).expect(200)).body.data.status).toBe('cancelled')
    })
  })

  describe('nobody has taken', () => {
    /**
     * Creates a business where the owner and Grace both cut hair, with a booking nobody has taken, held by Grace.
     *
     * @returns The business, Grace's place, the booking's id, `startIn`, which changes when it starts, and
     * `assign`, which runs the task and gives who has the booking.
     */
    const createWaiting = async () => {
      const business = await createBusiness()
      const { send, businessId, serviceId, ownerId, hire } = business
      const grace = await hire('grace')
      await send('patch', `/services/${serviceId}`, { staffIds: [ownerId, grace.id] }).expect(200)
      const { id } = (await send('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)).body.data as Booking
      await db.query('update bookings set staff_id = $1 where id = $2', [grace.id, id])
      const startIn = (minutes: number) => db.query("update bookings set starts_at = now() + $1 * interval '1 minute', ends_at = now() + ($1 + 60) * interval '1 minute' where id = $2", [minutes, id])
      const assign = async () => {
        await app.get(BookingsTasks).assignUntaken()
        return ((await send('get', `/bookings?businessId=${businessId}`).expect(200)).body.data.bookings as Booking[]).find((booking) => booking.id === id)!.staff?.id ?? null
      }
      return { ...business, grace, id, startIn, assign }
    }

    it('go to whoever holds them 2 hours before, and the business can still change that', async () => {
      const { send, ownerId, grace, id, startIn, assign } = await createWaiting()
      await startIn(121)
      expect(await assign()).toBeNull()
      await startIn(119)
      expect(await assign()).toBe(grace.id)
      await send('patch', `/bookings/${id}`, { staffId: ownerId, startsAt: at('11:00') }).expect(200)
      await startIn(60)
      expect(await assign()).toBe(ownerId)
    })

    it('go to someone else if who holds them can no longer come, and wait while nobody can', async () => {
      const { ownerId, grace, businessId, startIn, assign } = await createWaiting()
      await startIn(60)
      const block = (staffId: number) => db.query("insert into availabilities (type, business_id, staff_id, starts_at, ends_at) values ('blocked', $1, $2, now(), now() + interval '1 day')", [businessId, staffId])
      await block(grace.id)
      await block(ownerId)
      expect(await assign()).toBeNull()
      await db.query('delete from availabilities where staff_id = $1', [ownerId])
      expect(await assign()).toBe(ownerId)
    })

    it('are left alone once cancelled, or over', async () => {
      const { send, id, startIn, assign } = await createWaiting()
      await startIn(-61)
      expect(await assign()).toBeNull()
      await startIn(60)
      await send('post', `/bookings/${id}/cancel`).expect(200)
      expect(await assign()).toBeNull()
    })

    it('have someone at once when booked for the next 2 hours', async () => {
      const { send, businessId, serviceId } = await createWaiting()
      await send('put', '/availability/hours', { businessId, hours: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAt: '00:00', closesAt: '24:00' })) }).expect(200)
      const quarter = 15 * 60_000
      const next = Math.ceil((Date.now() + 60_000) / quarter) * quarter
      const startsAt = new Date(next).toISOString()
      expect((await send('post', '/bookings', { serviceId, startsAt }).expect(201)).body.data.staff).not.toBeNull()
      const later = new Date(Date.parse(startsAt.slice(0, 10)) + 3 * 86_400_000).toISOString()
      expect((await send('post', '/bookings', { serviceId, startsAt: later }).expect(201)).body.data.staff).toBeNull()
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

    it('tell the customer, once', async () => {
      const { send, serviceId } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      mailbox.sent = []
      const { id } = (await client('post', '/bookings', { serviceId, startsAt: at('09:00') }).expect(201)).body.data
      expect(await emails()).toEqual(['client@example.com Booking received'])

      await send('post', `/bookings/${id}/confirm`).expect(200)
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

    it('remind the owner of all the bookings to confirm, until none is left', async () => {
      const { send, serviceId } = await createBusiness()
      const client = await createUser('client', 'client@example.com')
      const book = async (time: string) => (await client('post', '/bookings', { serviceId, startsAt: at(time) }).expect(201)).body.data.id as number
      const [first, second] = [await book('09:00'), await book('10:00')]
      await send('post', '/bookings', { serviceId, startsAt: at('11:00') }).expect(201)
      const remind = async () => {
        mailbox.sent = []
        // Twice at once, as two instances would.
        await Promise.all([app.get(BookingsTasks).remindBusinesses(), app.get(BookingsTasks).remindBusinesses()])
        return mailbox.sent.map(({ to, subject }) => `${to} ${subject}`)
      }
      const reminded = (hoursAgo: number, id = first) => db.query("update bookings set confirmation_reminded_at = now() - $1 * interval '1 hour' where id = $2", [hoursAgo, id])
      const startsIn = (hours: number) => db.query("update bookings set starts_at = now() + $1 * interval '1 hour', ends_at = now() + ($1 + 1) * interval '1 hour' where id = $2", [hours, first])
      expect(await remind()).toEqual([])
      await reminded(23)
      expect(await remind()).toEqual([])
      await reminded(25)
      expect(await remind()).toEqual(['owner@example.com 2 bookings to confirm: Salon'])
      expect(mailbox.sent[0]!.text).toContain('- Haircut for Ada Lovelace, on Monday')
      expect(await remind()).toEqual([])

      // More often the day before, then once more 2 hours before, and at once when booked later than that.
      await startsIn(20)
      await reminded(2)
      expect(await remind()).toEqual([])
      await reminded(4)
      expect(await remind()).toHaveLength(1)
      await startsIn(1.9)
      await reminded(1)
      expect(await remind()).toHaveLength(1)
      expect(await remind()).toEqual([])
      await db.query('update bookings set confirmation_reminded_at = null where id = $1', [first])
      expect(await remind()).toHaveLength(1)

      await send('post', `/bookings/${second}/confirm`).expect(200)
      await reminded(4)
      expect(await remind()).toEqual(['owner@example.com 1 booking to confirm: Salon'])
      await send('post', `/bookings/${first}/cancel`).expect(200)
      await reminded(48)
      await reminded(48, second)
      expect(await remind()).toEqual([])
    })

    it('tell the customer to check 2 hours before, if it still is not confirmed', async () => {
      const { send, businessId, serviceId } = await createBusiness()
      await send('patch', `/businesses/mine/${businessId}`, { phone: '+21671123456' }).expect(200)
      const client = await createUser('client', 'client@example.com')
      const book = async (time: string) => (await client('post', '/bookings', { serviceId, startsAt: at(time) }).expect(201)).body.data.id as number
      const [waiting, confirmed] = [await book('09:00'), await book('10:00')]
      await send('post', `/bookings/${confirmed}/confirm`).expect(200)
      await emails()
      const warn = async () => {
        await app.get(BookingsTasks).warnUnconfirmed()
        return mailbox.sent.splice(0)
      }
      expect(await warn()).toEqual([])
      const soon = (id: number, minutes: number) => db.query("update bookings set starts_at = now() + $1 * interval '1 minute', ends_at = now() + ($1 + 10) * interval '1 minute' where id = $2", [minutes, id])
      await soon(confirmed, 30)
      await soon(waiting, BOOKING_CHANGE_NOTICE / 60 - 1)
      const [mail, ...others] = await warn()
      expect(others).toEqual([])
      expect(mail).toMatchObject({ to: 'client@example.com', subject: 'Booking not confirmed yet: Salon' })
      expect(mail!.text).toContain('Check with them before you come: +21671123456.')
      expect(await warn()).toEqual([])
      // Still theirs: nothing is cancelled, and the business can confirm it until it starts.
      expect((await send('post', `/bookings/${waiting}/confirm`).expect(200)).body.data.status).toBe('confirmed')
      expect(await emails()).toEqual(['client@example.com Booking confirmed'])
    })

    it('say at once to check a booking made for the next 2 hours', async () => {
      const { send, businessId, serviceId } = await createBusiness()
      await send('put', '/availability/hours', { businessId, hours: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAt: '00:00', closesAt: '24:00' })) }).expect(200)
      const client = await createUser('client', 'client@example.com')
      mailbox.sent = []
      const quarter = 15 * 60_000
      await client('post', '/bookings', { serviceId, startsAt: new Date(Math.ceil((Date.now() + 60_000) / quarter) * quarter).toISOString() }).expect(201)
      await Bun.sleep(200)
      expect(mailbox.sent.splice(0).map(({ text }) => text.includes('Check with them before you come.'))).toEqual([true])
      await app.get(BookingsTasks).warnUnconfirmed()
      expect(mailbox.sent).toEqual([])
      await app.get(BookingsTasks).remindBusinesses()
      expect(mailbox.sent.splice(0).map(({ to }) => to)).toEqual(['owner@example.com'])
    })

    it('remind the customer the day before, once', async () => {
      const { send, businessId, serviceId } = await createBusiness()
      await send('patch', `/businesses/mine/${businessId}`, { address: '12 rue A' }).expect(200)
      const client = await createUser('client', 'client@example.com')
      const { id } = (await client('post', '/bookings', { serviceId, startsAt: at('09:00') }).expect(201)).body.data
      const remind = async () => {
        await Bun.sleep(100)
        mailbox.sent = []
        await Promise.all([app.get(BookingsTasks).remindCustomers(), app.get(BookingsTasks).remindCustomers()])
        return mailbox.sent.map(({ to, subject }) => `${to} ${subject}`)
      }
      const startsIn = (hours: number) => db.query("update bookings set starts_at = now() + $1 * interval '1 hour', ends_at = now() + ($1 + 1) * interval '1 hour' where id = $2", [hours, id])
      const told = (hoursAgo: number) => db.query("update bookings set confirmation_email_sent_at = now() - $1 * interval '1 hour' where id = $2", [hoursAgo, id])

      // Not while it's pending.
      await startsIn(23)
      expect(await remind()).toEqual([])
      await send('post', `/bookings/${id}/confirm`).expect(200)
      await app.get(BookingsTasks).sendConfirmations()
      // Nor just after being told it's confirmed.
      expect(await remind()).toEqual([])
      await told(48)
      await startsIn(25)
      expect(await remind()).toEqual([])
      await startsIn(23)
      expect(await remind()).toEqual(['client@example.com Booking reminder: Salon'])
      expect(mailbox.sent[0]!.text).toContain('Address: 12 rue A.')
      expect(await remind()).toEqual([])

      // Moved, it is reminded of again.
      await send('patch', `/bookings/${id}`, { startsAt: at('10:00') }).expect(200)
      await told(48)
      await startsIn(23)
      expect(await remind()).toHaveLength(1)
      await db.query('update bookings set reminder_email_sent_at = null')
      await send('post', `/bookings/${id}/cancel`).expect(200)
      expect(await remind()).toEqual([])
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
      await send('post', '/bookings', { serviceId, startsAt: at('10:00') }).expect(201)
      await send('post', '/bookings', { serviceId, startsAt: at('10:30'), customer: WALK_IN }).expect(409)
      expect(await db.query('select id from users where email is null')).toEqual([])
    })

    it('gives all the bookings to whoever signs up with the number, verified or not', async () => {
      const [ada, bob] = [await createBusiness('ada@example.com'), await createBusiness('bob@example.com')]
      for (const { send, serviceId } of [ada, bob]) await send('post', '/bookings', { serviceId, startsAt: at('09:00'), customer: WALK_IN }).expect(201)

      // An owner must verify their address first: nothing moves.
      await request(app.getHttpServer()).post('/auth/register').send({ email: 'never@example.com', password: PASSWORD, firstName: 'No', lastName: 'One', role: 'owner', phone: WALK_IN.phone }).expect(201)
      expect(await db.query('select id from users where email is null')).toHaveLength(1)

      const client = await signUp('real@example.com', WALK_IN.phone)
      const mine = (await client('get', '/bookings').expect(200)).body.data.bookings as Booking[]
      expect(mine.map(({ business }) => business.id).sort((a, b) => a - b)).toEqual([ada.businessId, bob.businessId].sort((a, b) => a - b))
      expect(mine[0]!.customer).toMatchObject({ firstName: 'Real', phone: WALK_IN.phone })
      expect(await db.query('select id from users where email is null')).toEqual([])

      // From now on the number is theirs, for the businesses and for anyone else signing up.
      await ada.send('post', '/bookings', { serviceId: ada.serviceId, startsAt: at('10:00'), customer: WALK_IN }).expect(201)
      expect((await client('get', '/bookings').expect(200)).body.data.bookings).toHaveLength(3)
      const taken = await request(app.getHttpServer()).post('/auth/register').send({ email: 'thief@example.com', password: PASSWORD, firstName: 'A', lastName: 'B', phone: WALK_IN.phone }).expect(409)
      expect(taken.body.error.code).toBe('PHONE_ALREADY_USED')
    })

    it('gives them to an existing account that adds the number, unless another has it', async () => {
      const { send, serviceId } = await createBusiness()
      await send('post', '/bookings', { serviceId, startsAt: at('09:00'), customer: WALK_IN }).expect(201)
      const [client, other] = [await createUser('client', 'client@example.com'), await createUser('client', 'other@example.com')]
      expect((await client('patch', '/users/me', { phone: WALK_IN.phone }).expect(200)).body.data.phone).toBe(WALK_IN.phone)
      expect((await client('get', '/bookings').expect(200)).body.data.bookings).toHaveLength(1)
      expect((await other('patch', '/users/me', { phone: WALK_IN.phone }).expect(409)).body.error.code).toBe('PHONE_ALREADY_USED')

      await client('patch', '/users/me', { phone: null }).expect(200)
      await other('patch', '/users/me', { phone: WALK_IN.phone }).expect(200)
      expect((await other('get', '/bookings').expect(200)).body.data.bookings).toEqual([])
      expect((await client('get', '/bookings').expect(200)).body.data.bookings).toHaveLength(1)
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
