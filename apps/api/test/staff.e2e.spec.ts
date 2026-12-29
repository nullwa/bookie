import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getStorageToken } from '@nestjs/throttler'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { ROLE_ABILITIES, slugify, staffSchema, workplaceSchema } from '@bookie/kit'
import type { MailMessage, StaffRole, UserRole } from '@bookie/kit'

import { AppModule } from '@/app.module'
import { seedDatabase } from '@/database/seeds/database.seed'
import { MailService } from '@/modules/mail/mail.service'
import { UsersService } from '@/modules/users/users.service'

/**
 * The password of every account the tests create.
 */
const PASSWORD = 'correct horse battery'

/**
 * What the business gives for a new account, besides its username and role.
 */
const ACCOUNT = { firstName: 'Grace', lastName: 'Hopper', password: PASSWORD }

/**
 * Rate-limit storage that never blocks: the tests sign in more often than the limit allows.
 */
const unlimited = { increment: async () => ({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }) }

describe('Staff (e2e)', () => {
  let app: INestApplication<App>
  let db: DataSource
  const mails: MailMessage[] = []

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(getStorageToken())
      .useValue(unlimited)
      .overrideProvider(MailService)
      .useValue({ send: async (mail: MailMessage) => void mails.push(mail) })
      .compile()
    app = moduleRef.createNestApplication({ logger: false })
    await app.init()
    db = app.get(DataSource)
  })

  beforeEach(async () => {
    await db.query('truncate table users, login_attempts cascade')
    mails.length = 0
  })

  afterAll(async () => {
    await app.close()
  })

  //#region Helpers

  const post = (path: string, data: object) => request(app.getHttpServer()).post(path).send(data)

  /**
   * Signs an account in.
   *
   * @param email Its address.
   * @param password Its password.
   * @returns `send`, which sends a request as them.
   */
  const signIn = async (email: string, password = PASSWORD) => {
    const { body } = await post('/auth/login', { email, password }).expect(200)
    return (method: 'get' | 'post' | 'patch' | 'delete', path: string, data?: object) => request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${body.data.accessToken}`).send(data)
  }

  /**
   * Creates an account, verified unless told otherwise.
   *
   * @param role Its role.
   * @param email Its address.
   * @param verified Whether its address is verified.
   * @returns Its id.
   */
  const createUser = async (role: UserRole, email: string, verified = true) => {
    const { id } = await app.get(UsersService).create({ email, password: PASSWORD, firstName: 'Ada', lastName: 'Lovelace', role })
    if (verified) await db.query('update users set email_verified_at = now() where id = $1', [id])
    return id
  }

  /**
   * Creates an owner with a business.
   *
   * @param email The owner's address.
   * @returns `send`, which sends a request as them, the business, and the path that lists its staff.
   */
  const createBusiness = async (email = 'owner@example.com') => {
    await createUser('owner', email)
    const send = await signIn(email)
    const business = (await send('post', '/businesses', { name: `Salon ${email.split('@')[0]}` }).expect(201)).body.data
    return { send, business, path: `/staff?businessId=${business.id}` }
  }

  type Owner = Awaited<ReturnType<typeof createBusiness>>

  /**
   * Has a business create someone's account, and signs it in.
   *
   * @param by Who creates it.
   * @param username Their username.
   * @param role Their role.
   * @returns `send`, which sends a request as them, and their place in the business.
   */
  const hire = async ({ send, business }: { send: Owner['send']; business: { id: number } }, username: string, role: StaffRole = 'staff') => {
    const staff = (await send('post', '/staff', { ...ACCOUNT, businessId: business.id, username, role }).expect(201)).body.data
    return { send: await signIn(staff.email), staff }
  }

  const userOf = async (email: string) => (await db.query('select * from users where email = $1', [email]))[0]

  //#endregion

  describe('creating an account', () => {
    it("names it after the business, and lets it sign in at once, without any email", async () => {
      const owner = await createBusiness()
      const { send, staff } = await hire(owner, ' Grace.H ')
      expect(staffSchema.strict().safeParse(staff).success).toBe(true)
      expect(staff).toMatchObject({ businessId: owner.business.id, email: 'grace.h@salon-owner.bookie', firstName: 'Grace', role: 'staff', isActive: true })
      expect(await userOf(staff.email)).toMatchObject({ role: 'staff', abilities: [...ROLE_ABILITIES.staff] })
      expect((await userOf(staff.email)).password).toStartWith('$argon2id$')

      const workplace = (await send('get', '/staff/me').expect(200)).body.data
      expect(workplaceSchema.strict().safeParse(workplace).success).toBe(true)
      expect(workplace).toEqual({ staff, business: owner.business })
      expect((await owner.send('get', owner.path).expect(200)).body.data.slice(1)).toEqual([staff])

      // Neither a forgotten nor a changed password writes to an address without an inbox.
      await post('/auth/forgot-password', { email: staff.email }).expect(200)
      await send('post', '/auth/change-password', { currentPassword: PASSWORD, password: 'a password of her own' }).expect(200)
      await Bun.sleep(50)
      expect(mails).toEqual([])
    })

    it('takes a username once per business, and keeps the addresses of two businesses apart', async () => {
      const ada = await createBusiness('ada@example.com')
      const bob = await createBusiness('ada@example.org')
      expect([ada.business.slug, bob.business.slug]).toEqual(['salon-ada', 'salon-ada-2'])
      expect((await hire(ada, 'grace')).staff.email).toBe('grace@salon-ada.bookie')
      expect((await hire(bob, 'grace')).staff.email).toBe('grace@salon-ada-2.bookie')
      expect((await ada.send('post', '/staff', { ...ACCOUNT, businessId: ada.business.id, username: 'GRACE' }).expect(409)).body.error.code).toBe('EMAIL_ALREADY_USED')
      expect(await db.query('select id from staff')).toHaveLength(4)

      await ada.send('patch', `/businesses/mine/${ada.business.id}`, { name: 'Renamed' }).expect(200)
      expect((await hire(ada, 'joan')).staff.email).toBe('joan@salon-ada.bookie')
    })

    it('refuses invalid bodies, and nobody can register such an address', async () => {
      const owner = await createBusiness()
      const valid = { ...ACCOUNT, businessId: owner.business.id, username: 'grace' }
      for (const bad of [{}, { ...valid, businessId: undefined }, { ...valid, businessId: 0 }, { ...valid, username: 'a b' }, { ...valid, username: 'a@b.co' }, { ...valid, username: '-grace' }, { ...valid, password: 'short' }, { ...valid, role: 'owner' }, { ...valid, email: 'a@b.co' }, { ...valid, abilities: [] }]) {
        await owner.send('post', '/staff', bad).expect(400)
      }
      for (const query of ['', '?businessId=x', `?businessId=${owner.business.id}&role=staff`]) await owner.send('get', `/staff${query}`).expect(400)
      await post('/auth/register', { ...ACCOUNT, email: 'grace@salon-owner.bookie', phone: '+21620123456' }).expect(400)
    })

    it('makes a slug from any name', () => {
      expect(['Café Yasmine & Co', '  --Été!  ', 'صالون', 'a'.repeat(60)].map(slugify)).toEqual(['cafe-yasmine-co', 'ete', '', 'a'.repeat(40)])
    })
  })

  it("puts the owner first on the staff, but nobody changes the owner's account from there", async () => {
    const owner = await createBusiness()
    const manager = await hire(owner, 'boss', 'manager')
    const [first] = (await manager.send('get', owner.path).expect(200)).body.data
    expect(staffSchema.strict().safeParse(first).success).toBe(true)
    expect(first).toMatchObject({ userId: owner.business.ownerId, email: 'owner@example.com', role: 'owner' })

    const path = `/staff/${first.id}`
    await manager.send('post', `${path}/reset-password`, { password: 'another password' }).expect(403)
    await owner.send('post', `${path}/reset-password`, { password: 'another password' }).expect(403)
    await owner.send('patch', path, { role: 'staff' }).expect(403)
    await owner.send('post', `${path}/deactivate`).expect(403)
    await owner.send('delete', path).expect(403)
    await signIn('owner@example.com')
    expect(await userOf('owner@example.com')).toMatchObject({ role: 'owner', is_active: true })
  })

  describe('rights', () => {
    it("lets a manager create staff and reset their passwords, but not touch managers, roles or delete", async () => {
      const owner = await createBusiness()
      const manager = await hire(owner, 'boss', 'manager')
      const { staff } = await hire({ send: manager.send, business: owner.business }, 'grace')
      await manager.send('post', `/staff/${staff.id}/reset-password`, { password: 'another password' }).expect(200)

      await manager.send('post', '/staff', { ...ACCOUNT, businessId: owner.business.id, username: 'boss2', role: 'manager' }).expect(403)
      await manager.send('post', `/staff/${manager.staff.id}/reset-password`, { password: 'another password' }).expect(403)
      await manager.send('patch', `/staff/${staff.id}`, { role: 'manager' }).expect(403)
      await manager.send('post', `/staff/${staff.id}/deactivate`).expect(403)
      await manager.send('post', `/staff/${staff.id}/reactivate`).expect(403)
      await manager.send('delete', `/staff/${staff.id}`).expect(403)
      expect((await owner.send('get', owner.path).expect(200)).body.data).toHaveLength(3)
    })

    it('lets staff only see the list, unless they are given staff:mod', async () => {
      const owner = await createBusiness()
      const { send, staff } = await hire(owner, 'grace')
      expect((await send('get', owner.path).expect(200)).body.data.slice(1)).toEqual([staff])
      await send('post', '/staff', { ...ACCOUNT, businessId: owner.business.id, username: 'joan' }).expect(403)
      await send('post', `/staff/${staff.id}/reset-password`, { password: 'another password' }).expect(403)

      await db.query("update users set abilities = array_append(abilities, 'staff:mod') where id = $1", [staff.userId])
      await send('post', '/staff', { ...ACCOUNT, businessId: owner.business.id, username: 'joan' }).expect(201)
      await send('post', '/staff', { ...ACCOUNT, businessId: owner.business.id, username: 'boss', role: 'manager' }).expect(403)
    })

    it('shows clients and visitors nothing', async () => {
      const owner = await createBusiness()
      await createUser('client', 'client@example.com')
      const client = await signIn('client@example.com')
      await client('get', owner.path).expect(403)
      await client('get', '/staff/me').expect(403)
      await request(app.getHttpServer()).get(owner.path).expect(401)
      await post('/staff', { ...ACCOUNT, businessId: owner.business.id, username: 'grace' }).expect(401)
    })

    it("hides a business from other businesses' owners and managers", async () => {
      const ada = await createBusiness('ada@example.com')
      const bob = await createBusiness('bob@example.com')
      const { staff } = await hire(ada, 'grace')
      const manager = await hire(bob, 'boss', 'manager')

      for (const { send } of [bob, manager]) {
        await send('get', ada.path).expect(404)
        await send('post', '/staff', { ...ACCOUNT, businessId: ada.business.id, username: 'spy' }).expect(404)
        // Someone else's staff answers exactly as an id nobody has.
        const [theirs, nobody] = await Promise.all([staff.id, 2_000_000_000].map((id) => send('post', `/staff/${id}/reset-password`, { password: 'another password' }).expect(404)))
        expect(theirs!.body).toEqual(nobody!.body)
      }
      await bob.send('patch', `/staff/${staff.id}`, { role: 'manager' }).expect(404)
      await bob.send('post', `/staff/${staff.id}/deactivate`).expect(404)
      await bob.send('post', `/staff/${staff.id}/reactivate`).expect(404)
      await bob.send('delete', `/staff/${staff.id}`).expect(404)
      expect((await ada.send('get', ada.path).expect(200)).body.data.slice(1)).toEqual([staff])
      await signIn(staff.email)
    })
  })

  describe('changes', () => {
    it('changes a role and its abilities at once', async () => {
      const owner = await createBusiness()
      const { send, staff } = await hire(owner, 'grace')
      expect((await owner.send('patch', `/staff/${staff.id}`, { role: 'manager' }).expect(200)).body.data).toEqual({ ...staff, role: 'manager' })
      await send('post', '/staff', { ...ACCOUNT, businessId: owner.business.id, username: 'x' }).expect(400)
      await send('post', '/staff', { ...ACCOUNT, businessId: owner.business.id, username: 'joan' }).expect(201)
      await owner.send('patch', `/staff/${staff.id}`, { role: 'staff' }).expect(200)
      await send('post', '/staff', { ...ACCOUNT, businessId: owner.business.id, username: 'mary' }).expect(403)
      await owner.send('patch', `/staff/${staff.id}`, { role: 'owner' }).expect(400)
    })

    it('resets a password, which signs them out and unlocks their sign-in', async () => {
      const owner = await createBusiness()
      const { send, staff } = await hire(owner, 'grace')
      await db.query("insert into login_attempts (email, count, expires_at) values ($1, 50, now() + interval '10 minutes') on conflict (email) do update set count = 50, expires_at = excluded.expires_at", [staff.email])
      await post('/auth/login', { email: staff.email, password: PASSWORD }).expect(429)

      await owner.send('post', `/staff/${staff.id}/reset-password`, { password: 'short' }).expect(400)
      expect((await owner.send('post', `/staff/${staff.id}/reset-password`, { password: 'a brand new one' }).expect(200)).body.data).toEqual(staff)
      await send('get', '/auth/me').expect(401)
      await post('/auth/login', { email: staff.email, password: PASSWORD }).expect(401)
      await signIn(staff.email, 'a brand new one')
    })

    it('deactivates an account at once, and reactivates it', async () => {
      const owner = await createBusiness()
      const { send, staff } = await hire(owner, 'grace')
      expect((await owner.send('post', `/staff/${staff.id}/deactivate`).expect(200)).body.data).toEqual({ ...staff, isActive: false, bookings: [] })
      await send('get', owner.path).expect(403)
      expect((await post('/auth/login', { email: staff.email, password: PASSWORD }).expect(403)).body.error.code).toBe('ACCOUNT_DEACTIVATED')
      expect((await owner.send('get', owner.path).expect(200)).body.data.slice(1)).toEqual([{ ...staff, isActive: false }])

      await owner.send('post', `/staff/${staff.id}/reactivate`).expect(200)
      await send('get', '/auth/me').expect(401)
      await signIn(staff.email)
    })

    it('deletes an account for good, and frees its username', async () => {
      const owner = await createBusiness()
      const { send, staff } = await hire(owner, 'grace', 'manager')
      await send('post', '/auth/delete-account', { password: PASSWORD }).expect(403)
      await owner.send('delete', `/staff/${staff.id}`).expect(200)
      await owner.send('delete', `/staff/${staff.id}`).expect(404)

      expect(await userOf(staff.email)).toBeUndefined()
      await send('get', '/auth/me').expect(401)
      expect((await owner.send('get', owner.path).expect(200)).body.data.slice(1)).toEqual([])
      await hire(owner, 'grace')
    })

    it("deletes the staff's accounts with the owner's, and only them", async () => {
      const ada = await createBusiness('ada@example.com')
      const bob = await createBusiness('bob@example.com')
      const grace = await hire(ada, 'grace', 'manager')
      const joan = await hire(bob, 'joan')

      await ada.send('post', '/auth/delete-account', { password: PASSWORD }).expect(200)
      expect(await userOf(grace.staff.email)).toBeUndefined()
      expect(await userOf(joan.staff.email)).toMatchObject({ role: 'staff' })
      expect(await db.query('select id from staff')).toHaveLength(2)
    })
  })

  it('is seeded: the known owner, manager and staff work together', async () => {
    await seedDatabase(db, false)
    const send = await signIn('owner@bookie.test', 'password123')
    const [{ id }] = (await send('get', '/businesses/mine').expect(200)).body.data
    await hire({ send, business: { id } }, 'grace')
    await seedDatabase(db, false)
    const rows: { email: string }[] = await db.query("select u.email from staff s join users u on u.id = s.user_id join businesses b on b.id = s.business_id join users o on o.id = b.owner_id where o.email = 'owner@bookie.test'")
    expect(rows.map(({ email }) => email)).toEqual(expect.arrayContaining(['manager@bookie.test', 'staff@bookie.test']))
    expect(await db.query("select id from users where role in ('manager', 'staff') and id not in (select user_id from staff)")).toEqual([])
  })
})
