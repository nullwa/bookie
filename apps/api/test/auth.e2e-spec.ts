import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { Test } from '@nestjs/testing'
import { ThrottlerStorageService, getStorageToken } from '@nestjs/throttler'
import type { ThrottlerStorage } from '@nestjs/throttler'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { API_ERRORS, ROLE_ABILITIES } from '@bookie/kit'
import type { ApiError, ApiSuccess, LoginResponse, User } from '@bookie/kit'

import { AppModule } from '@/app.module'
import { hashToken } from '@/modules/users/users.service'

const valid = {
  email: 'ada@example.com',
  password: 'correct horse battery',
  firstName: 'Ada',
  lastName: 'Lovelace',
}

/** Rate-limit storage the tests can reset: each test gets a fresh budget (register allows 10 a minute). */
const throttlerStorage = {
  current: new ThrottlerStorageService(),
  increment(...args: Parameters<ThrottlerStorage['increment']>) {
    return this.current.increment(...args)
  },
  reset() {
    this.current.onApplicationShutdown()
    this.current = new ThrottlerStorageService()
  },
}

describe('Auth: register, login and profile (e2e)', () => {
  let app: INestApplication<App>
  let db: DataSource

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(getStorageToken())
      .useValue(throttlerStorage)
      .compile()
    app = moduleRef.createNestApplication({ logger: false })
    await app.init()
    db = app.get(DataSource)
  })

  beforeEach(async () => {
    await db.query('truncate table users cascade')
    throttlerStorage.reset()
  })

  afterAll(async () => {
    await app.close()
    throttlerStorage.current.onApplicationShutdown()
  })

  const register = (body: object) => request(app.getHttpServer()).post('/auth/register').send(body)

  /** The saved user, read straight from the database (the API doesn't return it). */
  const savedUser = async () => {
    const rows: Record<string, unknown>[] = await db.query(
      'select id, email, first_name, last_name, role, abilities, avatar_url, email_verified_at from users'
    )
    expect(rows).toHaveLength(1)
    return rows[0]!
  }

  it('creates a client by default and returns it without its password', async () => {
    const res = await register(valid).expect(201)
    const { data }: ApiSuccess<User> = res.body

    expect(data).toMatchObject({
      email: 'ada@example.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
      role: 'client',
      abilities: [],
      avatarUrl: null,
      googleId: null,
      emailVerifiedAt: null,
      isActive: true,
    })
    expect(data.id).toBeInteger()
    expect(Object.keys(data).sort()).toEqual(
      [
        'abilities', 'avatarUrl', 'createdAt', 'email', 'emailVerifiedAt', 'firstName',
        'googleId', 'id', 'isActive', 'lastName', 'role', 'updatedAt',
      ].sort()
    )
    expect(JSON.stringify(res.body)).not.toContain('argon2')
  })

  it('stores the password as an argon2id hash, never in clear', async () => {
    await register(valid).expect(201)
    const rows: { password: string }[] = await db.query('select password from users')

    expect(rows[0]!.password).toStartWith('$argon2id$')
    expect(await Bun.password.verify(valid.password, rows[0]!.password)).toBe(true)
  })

  it('creates an owner with the owner abilities', async () => {
    await register({ ...valid, role: 'owner' }).expect(201)
    expect(await savedUser()).toMatchObject({ role: 'owner', abilities: [...ROLE_ABILITIES.owner] })
  })

  it('normalizes the email (trimmed, lowercased)', async () => {
    await register({ ...valid, email: '  Ada@Example.COM ' }).expect(201)
    expect(await savedUser()).toMatchObject({ email: 'ada@example.com' })
  })

  it('refuses an email already used, whatever its case', async () => {
    await register(valid).expect(201)
    const res = await register({ ...valid, email: 'ADA@example.com' }).expect(409)
    const expected: ApiError = {
      success: false,
      error: { status: 409, code: 'EMAIL_ALREADY_USED', message: API_ERRORS.EMAIL_ALREADY_USED.message },
    }
    expect(res.body).toEqual(expected)
  })

  it.each(['admin', 'manager', 'staff'])('refuses to self-register as %s', async (role) => {
    const res = await register({ ...valid, role }).expect(400)
    expect(res.body.error.code).toBe('VALIDATION_FAILED')
    expect(res.body.error.issues.map((i: { path: string }) => i.path)).toEqual(['role'])
  })

  it('refuses invalid fields and reports each of them', async () => {
    const res = await register({ email: 'nope', password: 'short', firstName: ' ', lastName: 'Lovelace' }).expect(400)
    const paths = res.body.error.issues.map((i: { path: string }) => i.path).sort()
    expect(paths).toEqual(['email', 'firstName', 'password'])
  })

  it('refuses unknown fields, so nobody can set their own abilities', async () => {
    const res = await register({ ...valid, abilities: ['user:delete'] }).expect(400)
    expect(res.body.error.code).toBe('VALIDATION_FAILED')
  })

  describe('GET /auth/me', () => {
    /** An access token of this user, as login gives it. */
    const tokenOf = (user: User) =>
      app.get(JwtService).sign({ sub: String(user.id), role: user.role, abilities: user.abilities, purpose: 'access' })
    const me = (accessToken?: string) => {
      const req = request(app.getHttpServer()).get('/auth/me')
      return accessToken ? req.set('Authorization', `Bearer ${accessToken}`) : req
    }

    it("returns the signed-in user's profile, without its password", async () => {
      const { body }: { body: ApiSuccess<User> } = await register({ ...valid, role: 'owner' }).expect(201)
      const res = await me(tokenOf(body.data)).expect(200)
      expect(res.body).toEqual(body)
      expect(JSON.stringify(res.body)).not.toContain('argon2')
    })

    it('requires a token', async () => {
      const res = await me().expect(401)
      expect(res.body.error.code).toBe('UNAUTHORIZED')
    })

    it('refuses a token whose account was deactivated or deleted', async () => {
      const { body }: { body: ApiSuccess<User> } = await register(valid).expect(201)
      const token = tokenOf(body.data)

      await db.query('update users set is_active = false where id = $1', [body.data.id])
      await me(token).expect(401)

      await db.query('delete from users where id = $1', [body.data.id])
      await me(token).expect(401)
    })
  })

  describe('POST /auth/login', () => {
    const login = (body: object) => request(app.getHttpServer()).post('/auth/login').send(body)

    const invalidCredentials: ApiError = {
      success: false,
      error: { status: 401, code: 'INVALID_CREDENTIALS', message: API_ERRORS.INVALID_CREDENTIALS.message },
    }

    it('returns the access and refresh tokens, and the user', async () => {
      const { body: registered }: { body: ApiSuccess<User> } = await register(valid).expect(201)
      const res = await login({ email: valid.email, password: valid.password }).expect(200)
      const { data }: ApiSuccess<LoginResponse> = res.body

      expect(data.user).toEqual(registered.data)
      expect(data.accessToken).toBeString()
      expect(data.refreshToken).toBeString()
      expect(JSON.stringify(res.body)).not.toContain('argon2')

      // The access token opens the protected routes; the refresh token doesn't.
      const me = (token: string) => request(app.getHttpServer()).get('/auth/me').set('Authorization', `Bearer ${token}`)
      expect((await me(data.accessToken)).body).toEqual(registered)
      expect((await me(data.refreshToken)).status).toBe(401)
    })

    it('stores the refresh token only as its SHA-256 hash, one per login', async () => {
      await register(valid).expect(201)
      const first = await login({ email: valid.email, password: valid.password }).expect(200)
      const second = await login({ email: valid.email, password: valid.password }).expect(200)
      const tokens = [first.body.data.refreshToken, second.body.data.refreshToken] as string[]

      const rows: { token_hash: string }[] = await db.query('select token_hash from user_tokens order by id')
      expect(rows.map((row) => row.token_hash)).toEqual(tokens.map(hashToken))
      expect(tokens[0]).not.toBe(tokens[1])
    })

    it('finds the account whatever the case of the email', async () => {
      await register(valid).expect(201)
      await login({ email: '  ADA@Example.com ', password: valid.password }).expect(200)
    })

    it('answers a wrong password and an unknown email identically', async () => {
      await register(valid).expect(201)
      const wrongPassword = await login({ email: valid.email, password: 'not the password' }).expect(401)
      const unknownEmail = await login({ email: 'nobody@example.com', password: valid.password }).expect(401)

      expect(wrongPassword.body).toEqual(invalidCredentials)
      expect(unknownEmail.body).toEqual(invalidCredentials)
    })

    it('refuses a deactivated account, once its password is right', async () => {
      const { body }: { body: ApiSuccess<User> } = await register(valid).expect(201)
      await db.query('update users set is_active = false where id = $1', [body.data.id])

      await login({ email: valid.email, password: 'not the password' }).expect(401)
      const res = await login({ email: valid.email, password: valid.password }).expect(403)
      expect(res.body.error.code).toBe('FORBIDDEN')
    })

    it('refuses an invalid body', async () => {
      const res = await login({ email: 'nope', password: '' }).expect(400)
      expect(res.body.error.issues.map((i: { path: string }) => i.path).sort()).toEqual(['email', 'password'])
    })

    it('answers the 6th attempt within a minute with TOO_MANY_REQUESTS', async () => {
      for (let i = 0; i < 5; i++) await login({ email: valid.email, password: 'guess' }).expect(401)
      const res = await login({ email: valid.email, password: 'guess' }).expect(429)
      expect(res.body.error.code).toBe('TOO_MANY_REQUESTS')
    })
  })
})
