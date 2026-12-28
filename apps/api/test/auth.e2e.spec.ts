import { createHash } from 'node:crypto'

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { JwtService } from '@nestjs/jwt'
import { Test } from '@nestjs/testing'
import { ThrottlerStorageService, getStorageToken } from '@nestjs/throttler'
import type { ThrottlerStorage } from '@nestjs/throttler'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { API_ERRORS, ROLE_ABILITIES } from '@bookie/kit'
import type { ApiError, ApiErrorCode, ApiSuccess, AuthResponse, GoogleProfile, MailMessage, Session, User } from '@bookie/kit'

import { AppModule } from '@/app.module'
import { GOOGLE_LINK_COOKIE, GOOGLE_STATE_COOKIE, GoogleStrategy } from '@/common/strategies/google.strategy'
import { MailService } from '@/modules/mail/mail.service'
import { LOGIN_ATTEMPTS_MAX, hashToken } from '@/modules/users/users.service'
import { AuthTasks } from '@/modules/auth/auth.task'
import { UsersService } from '@/modules/users/users.service'
import { UsersTasks } from '@/modules/users/users.task'

const valid = {
  email: 'ada@example.com',
  password: 'correct horse battery',
  firstName: 'Ada',
  lastName: 'Lovelace',
}

/**
 * Rate-limit storage the tests can reset.
 * Each test gets a fresh budget (login allows 5 a minute).
 */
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

/**
 * Stands in for the {@link MailService}: keeps the emails instead of sending them.
 */
const mailbox = {
  sent: [] as MailMessage[],
  async send(mail: MailMessage) {
    this.sent.push(mail)
  },
}

/**
 * Ada's Google account, as `GoogleStrategy` reads it.
 * Each Google sign-in in the tests gets this profile, with the test's changes.
 */
const adaOnGoogle: GoogleProfile = { sub: 'google-ada', email: 'ada@example.com', emailVerified: true, firstName: 'Ada', lastName: 'Lovelace', avatarUrl: 'https://example.com/ada.png' }

/**
 * The last email sent to an address, waiting for it: emails go out in the background.
 *
 * @param email The address.
 * @param subject Only an email with this subject, if given.
 * @returns The email.
 * @throws Error if none arrives within 2 seconds.
 */
const mailTo = async (email: string, subject?: string): Promise<MailMessage> => {
  for (let waited = 0; waited < 2000; waited += 10) {
    const mail = mailbox.sent.findLast((sent) => sent.to === email && (!subject || sent.subject === subject))
    if (mail) return mail
    await Bun.sleep(10)
  }
  throw new Error(`No email to ${email}`)
}

/**
 * The verification link in the last email sent to an address, waiting for the email.
 *
 * @param email The address.
 * @returns The link's path and query, e.g. `/auth/verify-email?token=…`.
 */
const verificationLinkTo = async (email: string): Promise<string> => {
  const link = (await mailTo(email)).text.match(/\S+\/auth\/verify-email\?token=\S+/)?.[0]
  if (!link) throw new Error(`No verification link in the email to ${email}`)
  const { pathname, search } = new URL(link)
  return pathname + search
}

/**
 * The token of the password reset link in the last reset email sent to an address, waiting for it.
 *
 * @param email The address.
 * @param subject The email's subject: `Set your password` for an account without one.
 * @returns The token, as the web app's form would send it.
 */
const resetTokenTo = async (email: string, subject = 'Reset your password'): Promise<string> => {
  const link = (await mailTo(email, subject)).text.match(/\S+\/reset-password\?token=\S+/)?.[0]
  if (!link) throw new Error(`No reset link in the email to ${email}`)
  expect(link).toStartWith('http://localhost:3000/reset-password?token=')
  return new URL(link).searchParams.get('token')!
}

/**
 * Gives background work (a verification email that shouldn't go out) the time to finish.
 */
const settle = () => Bun.sleep(200)

/**
 * The error body the API answers with a code and its default message.
 *
 * @param code The error code.
 * @returns The whole body, as the API sends it.
 */
const errorOf = (code: ApiErrorCode): ApiError => ({
  success: false,
  error: { status: API_ERRORS[code].status, code, message: API_ERRORS[code].message },
})

describe('Auth (e2e)', () => {
  let app: INestApplication<App>
  let db: DataSource

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(getStorageToken())
      .useValue(throttlerStorage)
      .overrideProvider(MailService)
      .useValue(mailbox)
      .compile()
    app = moduleRef.createNestApplication({ logger: false })
    await app.init()
    db = app.get(DataSource)
  })

  beforeEach(async () => {
    await db.query('truncate table users, login_attempts cascade')
    throttlerStorage.reset()
    mailbox.sent = []
  })

  afterAll(async () => {
    await app.close()
    throttlerStorage.current.onApplicationShutdown()
  })

  const post = (path: string, body: object) => request(app.getHttpServer()).post(path).send(body)
  let phones = 0
  // Clients must give a phone number: a new one each time, unless the test says otherwise.
  const register = (body: object) => post('/auth/register', { phone: `+2165${String(++phones).padStart(7, '0')}`, ...body })
  const login = (body: object) => post('/auth/login', body)
  const refresh = (refreshToken: string) => post('/auth/refresh', { refreshToken })
  const logout = (refreshToken: string) => post('/auth/logout', { refreshToken })
  const resend = (email: string) => post('/auth/resend-verification', { email })
  const forgot = (email: string) => post('/auth/forgot-password', { email })
  const reset = (token: string, password: string) => post('/auth/reset-password', { token, password })
  const open = (path: string) => request(app.getHttpServer()).get(path)
  const signedIn = (accessToken: string, path: string, body: object = {}) => post(path, body).set('Authorization', `Bearer ${accessToken}`)
  const signedInGet = (accessToken: string, path: string) => request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${accessToken}`)
  const signedInDelete = (accessToken: string, path: string) => request(app.getHttpServer()).delete(path).set('Authorization', `Bearer ${accessToken}`)
  const me = (accessToken?: string) => {
    const req = request(app.getHttpServer()).get('/auth/me')
    return accessToken ? req.set('Authorization', `Bearer ${accessToken}`) : req
  }

  /**
   * Registers Ada, or someone else, verifies the address with the link from the email, and signs in.
   *
   * @param body The new account; Ada's unless given.
   * @returns What sign-in answered: the tokens and the user.
   */
  const registered = async (body: { email: string; password: string } & object = valid): Promise<AuthResponse> => {
    const { data: user } = (await register(body).expect(201)).body as ApiSuccess<User>
    await open(await verificationLinkTo(user.email)).expect(200)
    return ((await login({ email: user.email, password: body.password }).expect(200)).body as ApiSuccess<AuthResponse>).data
  }

  /**
   * The saved user, read straight from the database.
   *
   * @returns The only row of `users`, with its snake_case columns.
   */
  const savedUser = async () => {
    const rows: Record<string, unknown>[] = await db.query('select id, email, first_name, last_name, role, abilities, avatar_url, email_verified_at from users')
    expect(rows).toHaveLength(1)
    return rows[0]!
  }

  /**
   * The stored refresh tokens that can still be used.
   *
   * @returns Their hashes, oldest first.
   */
  const storedTokens = async () => {
    const rows: { token_hash: string }[] = await db.query('select token_hash from user_tokens where used_at is null order by id')
    return rows.map((row) => row.token_hash)
  }

  /**
   * Pretends the last emails went out long ago, so the cooldowns are over.
   */
  const cooldownOver = () => db.query("update users set verification_email_sent_at = now() - interval '1 hour', password_reset_email_sent_at = now() - interval '1 hour'")

  /**
   * Pretends the used refresh tokens were first used long ago, so their grace period is over.
   */
  const graceOver = () => db.query("update user_tokens set used_at = now() - interval '1 minute' where used_at is not null")

  /**
   * Deactivates an account, straight in the database.
   *
   * @param id The user's id.
   */
  const deactivate = (id: number) => db.query('update users set is_active = false where id = $1', [id])

  describe('POST /auth/register', () => {
    it('creates a client by default, and returns it without its password nor tokens', async () => {
      const res = await register(valid).expect(201)
      const { data }: ApiSuccess<User> = res.body

      expect(data).toMatchObject({
        email: 'ada@example.com',
        firstName: 'Ada',
        lastName: 'Lovelace',
        role: 'client',
        abilities: [],
        plan: 'standard',
        avatarUrl: null,
        googleId: null,
        emailVerifiedAt: null,
        isActive: true,
      })
      expect(data.id).toBeInteger()
      expect(Object.keys(data).sort()).toEqual(['abilities', 'avatarUrl', 'createdAt', 'email', 'emailVerifiedAt', 'firstName', 'googleId', 'id', 'isActive', 'lastName', 'phone', 'plan', 'role', 'updatedAt'].sort())
      expect(JSON.stringify(res.body)).not.toContain('argon2')
      expect(await storedTokens()).toEqual([])
    })

    it('emails a verification link, and refuses to sign an owner in until it is opened', async () => {
      await register({ ...valid, role: 'owner' }).expect(201)
      expect(await mailTo(valid.email)).toMatchObject({ to: valid.email, subject: 'Verify your email address' })
      expect((await mailTo(valid.email)).html).toContain((await verificationLinkTo(valid.email)).replaceAll('&', '&#38;'))
      await settle()
      expect(mailbox.sent).toHaveLength(1)

      const res = await login({ email: valid.email, password: valid.password }).expect(403)
      expect(res.body).toEqual(errorOf('EMAIL_NOT_VERIFIED'))
    })

    it('escapes the name in the HTML email', async () => {
      await register({ ...valid, firstName: '<b>Ada</b>' }).expect(201)
      const { html } = await mailTo(valid.email)
      expect(html).toContain('&#60;b&#62;Ada&#60;/b&#62;')
      expect(html).not.toContain('<b>Ada')
    })

    it('stores the password as an argon2id hash, never in clear', async () => {
      await registered()
      const rows: { password: string }[] = await db.query('select password from users')

      expect(rows[0]!.password).toStartWith('$argon2id$')
      expect(await Bun.password.verify(valid.password, rows[0]!.password)).toBe(true)
    })

    it('creates an owner with the owner abilities', async () => {
      await registered({ ...valid, role: 'owner' })
      expect(await savedUser()).toMatchObject({ role: 'owner', abilities: [...ROLE_ABILITIES.owner] })
    })

    it('normalizes the email (trimmed, lowercased)', async () => {
      await registered({ ...valid, email: '  Ada@Example.COM ' })
      expect(await savedUser()).toMatchObject({ email: 'ada@example.com' })
    })

    it('refuses an email already used, whatever its case', async () => {
      const { phone } = (await registered()).user
      const res = await register({ ...valid, email: 'ADA@example.com', phone }).expect(409)
      expect(res.body).toEqual(errorOf('EMAIL_ALREADY_USED'))
    })

    it.each(['admin', 'manager', 'staff'])('refuses to self-register as %s', async (role) => {
      const res = await register({ ...valid, role }).expect(400)
      expect(res.body.error.code).toBe('VALIDATION_FAILED')
      expect(res.body.error.issues.map((i: { path: string }) => i.path)).toEqual(['role'])
    })

    it('needs the phone number of a client, not of an owner', async () => {
      const res = await register({ ...valid, phone: undefined }).expect(400)
      expect(res.body.error.issues).toEqual([{ path: 'phone', message: 'A phone number is required' }])
      await register({ ...valid, phone: '20 123 456' }).expect(400)
      await register({ ...valid, phone: undefined, role: 'owner' }).expect(201)
    })

    it('refuses invalid fields and reports each of them', async () => {
      const res = await register({ phone: undefined, email: 'nope', password: 'short', firstName: ' ', lastName: 'Lovelace' }).expect(400)
      const paths = res.body.error.issues.map((i: { path: string }) => i.path).sort()
      expect(paths).toEqual(['email', 'firstName', 'password', 'phone'])
    })

    it('answers the 6th account within a minute with TOO_MANY_REQUESTS', async () => {
      for (let i = 0; i < 5; i++) await register({ ...valid, email: `ada${i}@example.com` }).expect(201)
      expect((await register({ ...valid, email: 'ada5@example.com' }).expect(429)).body.error.code).toBe('TOO_MANY_REQUESTS')
    })

    it('refuses unknown fields, so nobody can set their own abilities', async () => {
      const res = await register({ ...valid, abilities: ['user:delete'] }).expect(400)
      expect(res.body.error.code).toBe('VALIDATION_FAILED')
    })
  })

  describe('POST /auth/login', () => {
    const credentials = { email: valid.email, password: valid.password }

    it('returns the access and refresh tokens, and the user', async () => {
      const { user } = await registered()
      const res = await login(credentials).expect(200)
      const { data }: ApiSuccess<AuthResponse> = res.body

      expect(data.user).toEqual(user)
      expect(JSON.stringify(res.body)).not.toContain('argon2')
      // The access token opens the protected routes; the refresh token doesn't.
      expect((await me(data.accessToken).expect(200)).body.data).toEqual(user)
      await me(data.refreshToken).expect(401)
    })

    it('stores each refresh token only as its SHA-256 hash, one per login', async () => {
      const first = await registered()
      const second = (await login(credentials).expect(200)).body.data as AuthResponse

      expect(await storedTokens()).toEqual([hashToken(first.refreshToken), hashToken(second.refreshToken)])
      expect(first.refreshToken).not.toBe(second.refreshToken)
    })

    it('puts only the user id in the refresh token, and their rights in the access token', async () => {
      const { user, accessToken, refreshToken } = await registered({ ...valid, role: 'owner' })
      const jwt = app.get(JwtService)

      expect(jwt.decode(accessToken)).toMatchObject({ sub: String(user.id), role: 'owner', abilities: [...ROLE_ABILITIES.owner], purpose: 'access' })
      const refreshPayload = jwt.decode(refreshToken)
      expect(refreshPayload).toMatchObject({ sub: String(user.id), purpose: 'refresh' })
      expect(refreshPayload).not.toContainKeys(['role', 'abilities'])
    })

    it('finds the account whatever the case of the email', async () => {
      await registered()
      await login({ email: '  ADA@Example.com ', password: valid.password }).expect(200)
    })

    it('answers a wrong password and an unknown email identically', async () => {
      await registered()
      const wrongPassword = await login({ email: valid.email, password: 'not the password' }).expect(401)
      const unknownEmail = await login({ email: 'nobody@example.com', password: valid.password }).expect(401)

      expect(wrongPassword.body).toEqual(errorOf('INVALID_CREDENTIALS'))
      expect(unknownEmail.body).toEqual(errorOf('INVALID_CREDENTIALS'))
    })

    it('answers a deactivated account with ACCOUNT_DEACTIVATED, once its password is right', async () => {
      const { user } = await registered()
      await deactivate(user.id)

      await login({ email: valid.email, password: 'not the password' }).expect(401)
      const res = await login(credentials).expect(403)
      expect(res.body).toEqual(errorOf('ACCOUNT_DEACTIVATED'))
    })

    it('signs in a client who never verified their address, without another email', async () => {
      await register(valid).expect(201)
      await mailTo(valid.email)
      mailbox.sent = []
      await cooldownOver()

      const { data } = (await login(credentials).expect(200)).body as ApiSuccess<AuthResponse>
      expect(data.user.emailVerifiedAt).toBeNull()
      await me(data.accessToken).expect(200)
      await refresh(data.refreshToken).expect(200)
      await settle()
      expect(mailbox.sent).toEqual([])
    })

    it('answers an unverified owner with EMAIL_NOT_VERIFIED, once their password is right', async () => {
      await register({ ...valid, role: 'owner' }).expect(201)

      await login({ email: valid.email, password: 'not the password' }).expect(401)
      const res = await login(credentials).expect(403)
      expect(res.body).toEqual(errorOf('EMAIL_NOT_VERIFIED'))
    })

    it('emails a new verification link to an unverified owner, only once their password is right', async () => {
      await register({ ...valid, role: 'owner' }).expect(201)
      await mailTo(valid.email)
      mailbox.sent = []
      await cooldownOver()

      await login({ email: valid.email, password: 'not the password' }).expect(401)
      await settle()
      expect(mailbox.sent).toEqual([])

      await login(credentials).expect(403)
      await open(await verificationLinkTo(valid.email)).expect(200)
      await login(credentials).expect(200)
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

    describe('the limit per email address', () => {
      /**
       * Tries wrong passwords on an address, each as if from another IP address.
       *
       * @param email The address.
       * @param times How many.
       */
      const guess = async (email: string, times: number) => {
        for (let i = 0; i < times; i++) {
          throttlerStorage.reset()
          await login({ email, password: 'guess' }).expect(401)
        }
        throttlerStorage.reset()
      }

      it('refuses even the right password past it, and only for that address', async () => {
        await registered()
        await registered({ ...valid, email: 'grace@example.com' })
        await guess(valid.email, LOGIN_ATTEMPTS_MAX)

        expect((await login(credentials).expect(429)).body.error.message).toContain('reset your password')
        await login({ ...credentials, email: 'grace@example.com' }).expect(200)
      })

      it('answers the same for an address without an account', async () => {
        await guess('nobody@example.com', LOGIN_ATTEMPTS_MAX)
        expect((await login({ ...credentials, email: 'nobody@example.com' }).expect(429)).body.error.message).toContain('reset your password')
      })

      it('holds against requests sent all at once', async () => {
        await registered()
        throttlerStorage.reset()
        const { current } = throttlerStorage
        const increment = current.increment.bind(current)
        current.increment = async () => ({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 })
        try {
          const answers = await Promise.all(Array.from({ length: LOGIN_ATTEMPTS_MAX + 5 }, () => login({ email: valid.email, password: 'guess' })))
          expect(answers.filter(({ status }) => status === 401)).toHaveLength(LOGIN_ATTEMPTS_MAX)
        } finally {
          current.increment = increment
        }
      })

      it('starts again after a successful sign-in, once expired, and after a password reset', async () => {
        // Around 35 password hashes, more than fit in the default 5 seconds: hence the longer timeout.
        await registered()
        await guess(valid.email, LOGIN_ATTEMPTS_MAX - 1)
        await login(credentials).expect(200)
        await guess(valid.email, LOGIN_ATTEMPTS_MAX)
        await login(credentials).expect(429)

        await db.query("update login_attempts set expires_at = now() - interval '1 second'")
        await login(credentials).expect(200)

        await guess(valid.email, LOGIN_ATTEMPTS_MAX)
        await forgot(valid.email).expect(200)
        await reset(await resetTokenTo(valid.email), 'a brand new passphrase').expect(200)
        await login({ email: valid.email, password: 'a brand new passphrase' }).expect(200)
      }, 20_000)

      it('is deleted by the hourly task once expired, and only then', async () => {
        await guess('old@example.com', 1)
        await guess('recent@example.com', 1)
        await db.query("update login_attempts set expires_at = now() - interval '1 minute' where email = 'old@example.com'")

        await app.get(UsersTasks).deleteExpiredLoginAttempts()
        expect(await db.query('select email from login_attempts')).toEqual([{ email: 'recent@example.com' }])
      })
    })
  })

  describe('POST /auth/refresh', () => {
    it('swaps the refresh token for a new pair, and the user', async () => {
      const { user, refreshToken } = await registered()
      const { data } = (await refresh(refreshToken).expect(200)).body as ApiSuccess<AuthResponse>

      expect(data.user).toEqual(user)
      expect(data.refreshToken).not.toBe(refreshToken)
      expect((await me(data.accessToken).expect(200)).body.data).toEqual(user)
      expect(await storedTokens()).toEqual([hashToken(data.refreshToken)])
    })

    it('accepts a refresh token again during the grace period, in the same session', async () => {
      const { refreshToken } = await registered()
      const tabs = await Promise.all([refresh(refreshToken), refresh(refreshToken)])
      expect(tabs.map(({ status }) => status)).toEqual([200, 200])

      for (const { body } of tabs) {
        const { data } = body as ApiSuccess<AuthResponse>
        await me(data.accessToken).expect(200)
        await refresh(data.refreshToken).expect(200)
      }
      expect(await db.query('select id from user_sessions')).toHaveLength(1)
    })

    it('counts the grace period from the first use, not the last', async () => {
      const { refreshToken } = await registered()
      await refresh(refreshToken).expect(200)
      await db.query("update user_tokens set used_at = now() - interval '20 seconds' where used_at is not null")
      await refresh(refreshToken).expect(200)

      const [{ age }] = (await db.query('select extract(epoch from now() - used_at)::float as age from user_tokens where token_hash = $1', [hashToken(refreshToken)])) as [{ age: number }]
      expect(age).toBeGreaterThanOrEqual(20)
    })

    it('refuses a used refresh token once the grace period is over', async () => {
      const { refreshToken } = await registered()
      await refresh(refreshToken).expect(200)
      await graceOver()

      const res = await refresh(refreshToken).expect(401)
      expect(res.body).toEqual(errorOf('UNAUTHORIZED'))
    })

    it('ends the session when a used refresh token comes back, and leaves the other devices alone', async () => {
      const { refreshToken: stolen } = await registered()
      const otherDevice = (await login({ email: valid.email, password: valid.password }).expect(200)).body.data as AuthResponse
      const swapped = (await refresh(stolen).expect(200)).body.data as AuthResponse

      // The thief replays the token the user already swapped (or the other way round).
      await graceOver()
      await refresh(stolen).expect(401)

      await refresh(swapped.refreshToken).expect(401)
      await me(swapped.accessToken).expect(401)
      await refresh(otherDevice.refreshToken).expect(200)
    })

    it('refuses an access token, a forged token, another algorithm and garbage', async () => {
      const { user, accessToken } = await registered()
      const forged = new JwtService({ secret: 'x'.repeat(32) }).sign({ sub: String(user.id), purpose: 'refresh' })
      const otherAlgorithm = new JwtService({ secret: app.get(ConfigService).get('AUTH_JWT_REFRESH_SECRET') }).sign({ sub: String(user.id), purpose: 'refresh' }, { algorithm: 'HS512' })

      await refresh(accessToken).expect(401)
      await refresh(forged).expect(401)
      await refresh(otherAlgorithm).expect(401)
      await refresh('not-a-token').expect(401)
    })

    it('gives the rights the user has now, not those of the old token', async () => {
      const { user, refreshToken } = await registered()
      await db.query("update users set role = 'owner', abilities = $2 where id = $1", [user.id, ROLE_ABILITIES.owner])

      const { data } = (await refresh(refreshToken).expect(200)).body as ApiSuccess<AuthResponse>
      expect(app.get(JwtService).decode(data.accessToken)).toMatchObject({ role: 'owner', abilities: [...ROLE_ABILITIES.owner] })
    })

    it('answers a deactivated account with ACCOUNT_DEACTIVATED', async () => {
      const { user, refreshToken } = await registered()
      await deactivate(user.id)

      const res = await refresh(refreshToken).expect(403)
      expect(res.body).toEqual(errorOf('ACCOUNT_DEACTIVATED'))
    })

    it('answers an owner whose address is no longer verified with EMAIL_NOT_VERIFIED', async () => {
      const { user, refreshToken } = await registered({ ...valid, role: 'owner' })
      await db.query('update users set email_verified_at = null where id = $1', [user.id])

      const res = await refresh(refreshToken).expect(403)
      expect(res.body).toEqual(errorOf('EMAIL_NOT_VERIFIED'))
    })

    it('refuses an invalid body', async () => {
      const res = await post('/auth/refresh', {}).expect(400)
      expect(res.body.error.code).toBe('VALIDATION_FAILED')
    })
  })

  describe('GET /auth/verify-email', () => {
    /**
     * When the saved user's address was verified.
     *
     * @returns The date, or `null` while it isn't.
     */
    const verifiedAt = async (): Promise<Date | null> => (await savedUser()).email_verified_at as Date | null

    it('verifies the address, answers with a page, and lets the user sign in', async () => {
      await register(valid).expect(201)
      const res = await open(await verificationLinkTo(valid.email)).expect(200)

      expect(res.headers['content-type']).toContain('text/html')
      expect(res.headers['cache-control']).toBe('no-store')
      expect(res.text).toContain('Email verified')
      expect(await verifiedAt()).toBeInstanceOf(Date)
      await login({ email: valid.email, password: valid.password }).expect(200)
    })

    it('accepts the link again, and keeps the first date', async () => {
      await register(valid).expect(201)
      const link = await verificationLinkTo(valid.email)
      await open(link).expect(200)
      const first = await verifiedAt()

      await open(link).expect(200)
      expect(await verifiedAt()).toEqual(first)
    })

    it('refuses an expired link, a forged one, an access token, another algorithm, garbage and no token, with a page', async () => {
      const { data: user } = (await register(valid).expect(201)).body as ApiSuccess<User>
      const payload = { sub: String(user.id), email: user.email, purpose: 'email-verification' }
      const jwt = app.get(JwtService)
      const tokens = [
        jwt.sign(payload, { expiresIn: -10 }),
        new JwtService({ secret: 'x'.repeat(32) }).sign(payload),
        jwt.sign({ sub: String(user.id), role: 'client', abilities: [], purpose: 'access' }),
        new JwtService({ secret: app.get(ConfigService).get('AUTH_JWT_SECRET') }).sign(payload, { algorithm: 'HS512' }),
        'not-a-token',
      ]

      for (const token of tokens) {
        const res = await open(`/auth/verify-email?token=${token}`).expect(400)
        expect(res.text).toContain('Link not valid')
      }
      await open('/auth/verify-email').expect(400)
      expect(await verifiedAt()).toBeNull()
    })

    it('refuses a link sent to an address the account no longer has', async () => {
      await register(valid).expect(201)
      await db.query("update users set email = 'grace@example.com'")

      await open(await verificationLinkTo(valid.email)).expect(400)
      expect(await verifiedAt()).toBeNull()
    })
  })

  describe('POST /auth/resend-verification', () => {
    it('emails a new link to an unverified account, and the link works', async () => {
      await register(valid).expect(201)
      await mailTo(valid.email)
      mailbox.sent = []
      await cooldownOver()

      const res = await resend('  ADA@example.com ').expect(200)
      expect(res.body).toEqual({ success: true, data: null })
      await open(await verificationLinkTo(valid.email)).expect(200)
      expect(mailbox.sent.map((mail) => mail.to)).toEqual([valid.email])
    })

    it('sends at most one email per cooldown to an address, answering as usual', async () => {
      await register(valid).expect(201)
      await mailTo(valid.email)
      mailbox.sent = []

      await resend(valid.email).expect(200)
      await resend(valid.email).expect(200)
      await settle()
      expect(mailbox.sent).toEqual([])

      await cooldownOver()
      await Promise.all([resend(valid.email).expect(200), resend(valid.email).expect(200)])
      await mailTo(valid.email)
      await settle()
      expect(mailbox.sent).toHaveLength(1)
    })

    it('answers the same, and sends nothing, for a verified or unknown address', async () => {
      await registered()
      mailbox.sent = []
      await cooldownOver()

      const verified = await resend(valid.email).expect(200)
      const unknown = await resend('nobody@example.com').expect(200)
      expect(verified.body).toEqual(unknown.body)
      await settle()
      expect(mailbox.sent).toEqual([])
    })

    it('sends nothing to a deactivated account', async () => {
      const { data: user } = (await register(valid).expect(201)).body as ApiSuccess<User>
      await mailTo(valid.email)
      await deactivate(user.id)
      mailbox.sent = []
      await cooldownOver()

      await resend(valid.email).expect(200)
      await settle()
      expect(mailbox.sent).toEqual([])
    })

    it('refuses an invalid body', async () => {
      const res = await post('/auth/resend-verification', { email: 'nope' }).expect(400)
      expect(res.body.error.code).toBe('VALIDATION_FAILED')
    })

    it('answers the 6th request within a minute with TOO_MANY_REQUESTS', async () => {
      for (let i = 0; i < 5; i++) await resend(valid.email).expect(200)
      expect((await resend(valid.email).expect(429)).body.error.code).toBe('TOO_MANY_REQUESTS')
    })
  })

  describe('Password reset', () => {
    const newPassword = 'a brand new passphrase'

    it('emails a link to the web app, whose token sets a new password once', async () => {
      await registered()
      const res = await forgot('  ADA@example.com ').expect(200)
      expect(res.body).toEqual({ success: true, data: null })
      const token = await resetTokenTo(valid.email)

      expect((await reset(token, newPassword).expect(200)).body).toEqual({ success: true, data: null })
      await login({ email: valid.email, password: valid.password }).expect(401)
      await login({ email: valid.email, password: newPassword }).expect(200)

      expect((await reset(token, 'yet another passphrase').expect(400)).body).toEqual(errorOf('RESET_TOKEN_INVALID'))
      await login({ email: valid.email, password: newPassword }).expect(200)
    })

    it('emails the user that their password was changed, with a way back if it was not them', async () => {
      await registered()
      await forgot(valid.email).expect(200)
      await reset(await resetTokenTo(valid.email), newPassword).expect(200)

      const mail = await mailTo(valid.email, 'Your password was changed')
      expect(mail.text).toContain('http://localhost:3000/forgot-password')
      expect(mail.text).not.toContain('The link works for')
    })

    it('signs the user out of every device', async () => {
      const { refreshToken } = await registered()
      await forgot(valid.email).expect(200)
      await reset(await resetTokenTo(valid.email), newPassword).expect(200)

      await refresh(refreshToken).expect(401)
      expect(await storedTokens()).toEqual([])
    })

    it('makes older links stop working once the password changes', async () => {
      await registered()
      await forgot(valid.email).expect(200)
      const older = await resetTokenTo(valid.email)
      mailbox.sent = []
      await cooldownOver()
      await forgot(valid.email).expect(200)

      await reset(await resetTokenTo(valid.email), newPassword).expect(200)
      await reset(older, 'yet another passphrase').expect(400)
    })

    it('verifies the address of an account that never did, so the real owner gets it back', async () => {
      await register(valid).expect(201)
      await forgot(valid.email).expect(200)
      await reset(await resetTokenTo(valid.email), newPassword).expect(200)

      expect(await savedUser()).toMatchObject({ email_verified_at: expect.any(Date) })
      await login({ email: valid.email, password: newPassword }).expect(200)
    })

    it('answers the same, and sends nothing, for an unknown or deactivated address', async () => {
      const { user } = await registered()
      await deactivate(user.id)
      mailbox.sent = []

      const deactivated = await forgot(valid.email).expect(200)
      const unknown = await forgot('nobody@example.com').expect(200)
      expect(deactivated.body).toEqual(unknown.body)
      await settle()
      expect(mailbox.sent).toEqual([])
    })

    it('sends at most one email per cooldown to an address', async () => {
      await registered()
      mailbox.sent = []

      await Promise.all([forgot(valid.email).expect(200), forgot(valid.email).expect(200)])
      await forgot(valid.email).expect(200)
      await resetTokenTo(valid.email)
      await settle()
      expect(mailbox.sent).toHaveLength(1)
    })

    it('refuses an expired token, a forged one, a verification token and garbage, and keeps the password', async () => {
      const { user } = await registered()
      const jwt = app.get(JwtService)
      const payload = { sub: String(user.id), stamp: '0'.repeat(16), purpose: 'password-reset' }
      await forgot(valid.email).expect(200)
      const { sub, stamp, purpose } = jwt.decode<typeof payload>(await resetTokenTo(valid.email))
      const real = { sub, stamp, purpose }

      const tokens = [jwt.sign(real, { expiresIn: -10 }), new JwtService({ secret: 'x'.repeat(32) }).sign(real), jwt.sign(payload), jwt.sign({ sub: String(user.id), email: user.email, purpose: 'email-verification' }), 'not-a-token']
      for (const token of tokens) expect((await reset(token, newPassword).expect(400)).body).toEqual(errorOf('RESET_TOKEN_INVALID'))
      await login({ email: valid.email, password: valid.password }).expect(200)
    })

    it('refuses a new password that breaks the rules', async () => {
      await registered()
      await forgot(valid.email).expect(200)
      const res = await reset(await resetTokenTo(valid.email), 'short').expect(400)
      expect(res.body.error.issues.map((i: { path: string }) => i.path)).toEqual(['password'])
    })
  })

  describe('Google sign-in (/auth/google)', () => {
    /**
     * What the fake Google answers with, for the next sign-in.
     * Ada's account ({@link adaOnGoogle}) unless a test changes it.
     */
    let googleAnswers: GoogleProfile
    /**
     * What the API sent to Google's token endpoint, last time.
     * `undefined` until the API swaps a code, so a test can tell it never did.
     */
    let tokenRequest: Record<string, string> | undefined

    beforeAll(() => {
      // Google's side is faked where passport-oauth2 talks to it: the code swap and the profile.
      const strategy = app.get(GoogleStrategy) as unknown as {
        _oauth2: { getOAuthAccessToken: (code: string, params: Record<string, string>, callback: (...args: unknown[]) => void) => void }
        userProfile: (accessToken: string, done: (error: unknown, profile?: object) => void) => void
      }
      strategy._oauth2.getOAuthAccessToken = (_code, params, callback) => {
        tokenRequest = params
        callback(null, 'google-access-token', 'google-refresh-token', {})
      }
      strategy.userProfile = (_accessToken, done) => {
        const { sub, email, emailVerified, firstName, lastName, avatarUrl } = googleAnswers
        done(null, { id: sub, displayName: `${firstName} ${lastName}`, name: { givenName: firstName, familyName: lastName }, emails: [{ value: email, verified: emailVerified }], photos: avatarUrl ? [{ value: avatarUrl }] : [] })
      }
    })

    beforeEach(() => {
      googleAnswers = adaOnGoogle
      tokenRequest = undefined
    })

    /**
     * Opens `GET /auth/google`, as the browser would.
     *
     * @param query The query, e.g. `?link=1`.
     * @param cookie The `name=value` cookie pairs the browser sends, if any.
     * @returns Where it redirects (Google), the state cookie it set, and every cookie it set or cleared.
     */
    const start = async (query = '', cookie?: string) => {
      const req = open(`/auth/google${query}`)
      const res = await (cookie ? req.set('Cookie', cookie) : req).expect(302)
      const cookies = res.headers['set-cookie'] as unknown as string[]
      const state = cookies.find((c) => c.startsWith(`${GOOGLE_STATE_COOKIE}=`))!
      return { google: new URL(res.headers.location!), cookie: state, pair: state.split(';')[0]!, cookies }
    }

    /**
     * Opens `GET /auth/google/callback`, as Google would send the browser.
     *
     * @param query The callback's query.
     * @param cookie The `name=value` cookie pair the browser sends, if any.
     * @returns What the web app gets in the URL fragment.
     */
    const callback = async (query: Record<string, string>, cookie?: string) => {
      const req = open(`/auth/google/callback?${new URLSearchParams(query).toString()}`)
      const res = await (cookie ? req.set('Cookie', cookie) : req).expect(302)
      const target = new URL(res.headers.location!)
      expect(target.origin + target.pathname).toBe('http://localhost:3000/auth/google/callback')
      return Object.fromEntries(new URLSearchParams(target.hash.slice(1)))
    }

    /**
     * Signs in with Google from start to end, Google answering with Ada's profile and these changes.
     *
     * @param changes What differs from {@link adaOnGoogle}.
     * @returns What the web app gets: `refreshToken`, or `error`.
     */
    const throughGoogle = async (changes: Partial<GoogleProfile> = {}) => {
      googleAnswers = { ...adaOnGoogle, ...changes }
      const { google, pair } = await start()
      return callback({ code: 'google-code', state: google.searchParams.get('state')! }, pair)
    }

    /**
     * Signs in with Google, then swaps the handed-off token like the web app does.
     *
     * @param changes What differs from {@link adaOnGoogle}.
     * @returns What `POST /auth/refresh` answered.
     */
    const googleSignedIn = async (changes: Partial<GoogleProfile> = {}): Promise<AuthResponse> => {
      const { refreshToken } = await throughGoogle(changes)
      expect(refreshToken).toBeString()
      return ((await refresh(refreshToken!).expect(200)).body as ApiSuccess<AuthResponse>).data
    }

    it('redirects to Google with a state and a PKCE challenge, tied to the browser by an httpOnly cookie', async () => {
      const { google, cookie, pair } = await start()

      expect(google.origin + google.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
      expect(Object.fromEntries(google.searchParams)).toMatchObject({ client_id: 'test-client.apps.googleusercontent.com', response_type: 'code', scope: 'openid email profile', code_challenge_method: 'S256' })
      expect(google.searchParams.get('redirect_uri')).toEndWith('/auth/google/callback')
      expect(cookie).toContain('HttpOnly')
      expect(cookie).toContain('Path=/auth/google')
      expect(cookie).toContain('SameSite=Lax')

      await callback({ code: 'google-code', state: google.searchParams.get('state')! }, pair)
      const verifier = tokenRequest!.code_verifier!
      expect(createHash('sha256').update(verifier).digest('base64url')).toBe(google.searchParams.get('code_challenge')!)
    })

    it('creates a verified client account without a password, then signs in to the same one', async () => {
      const { user } = await googleSignedIn()
      expect(user).toMatchObject({ email: valid.email, firstName: 'Ada', lastName: 'Lovelace', role: 'client', googleId: 'google-ada', avatarUrl: 'https://example.com/ada.png', emailVerifiedAt: expect.any(String) })

      const again = await googleSignedIn({ email: 'ada.new@example.com' })
      expect(again.user.id).toBe(user.id)
      expect(again.user.email).toBe(valid.email)
    })

    it('hands the web app a refresh token that lives 2 minutes and works once', async () => {
      const { refreshToken } = await throughGoogle()
      const { iat, exp } = app.get(JwtService).decode<{ iat: number; exp: number }>(refreshToken!)
      expect(exp - iat).toBe(120)

      const { data } = (await refresh(refreshToken!).expect(200)).body as ApiSuccess<AuthResponse>
      await refresh(refreshToken!).expect(401)
      expect(await storedTokens()).toEqual([])
      expect(data.refreshToken).toBeString()
    })

    it('creates an owner when started with ?role=owner, and a client for a role nobody may pick', async () => {
      const signUpAs = async (role: string, changes: Partial<GoogleProfile>) => {
        googleAnswers = { ...adaOnGoogle, ...changes }
        const { google, pair } = await start(`?role=${role}`)
        const { refreshToken } = await callback({ code: 'google-code', state: google.searchParams.get('state')! }, pair)
        return ((await refresh(refreshToken!).expect(200)).body as ApiSuccess<AuthResponse>).data.user
      }

      expect(await signUpAs('owner', {})).toMatchObject({ role: 'owner', abilities: [...ROLE_ABILITIES.owner] })
      expect(await signUpAs('admin', { sub: 'google-grace', email: 'grace@example.com' })).toMatchObject({ role: 'client', abilities: [] })
      // An existing account keeps its role.
      expect(await signUpAs('owner', { sub: 'google-grace', email: 'grace@example.com' })).toMatchObject({ role: 'client', abilities: [] })
    })

    it('links an account with the same email, which keeps its password', async () => {
      const { user } = await registered()
      expect((await googleSignedIn()).user).toMatchObject({ id: user.id, googleId: 'google-ada' })
      await login({ email: valid.email, password: valid.password }).expect(200)
    })

    it("gives an unverified account, Google link included, back to the address's owner", async () => {
      const users = app.get(UsersService)
      const squat = async () => {
        await db.query('truncate table users cascade')
        const { id } = await users.create({ email: valid.email, password: valid.password, firstName: 'Not', lastName: 'Ada', role: 'client' })
        await users.linkGoogle(id, { ...adaOnGoogle, sub: 'google-squatter' })
        return id
      }
      const id = await squat()
      expect(await users.signInWithGoogle(adaOnGoogle, 'client')).toMatchObject({ id, googleId: 'google-ada' })
      expect(await users.hasPassword(id)).toBe(false)

      const again = await squat()
      expect(await users.resetPassword(again, (await users.passwordStampOf(again))!, 'a brand new passphrase')).toMatchObject({ googleId: null, emailVerifiedAt: expect.any(String) })
    })

    it('takes over an account whose email was never verified: its password goes', async () => {
      const { data: user } = (await register(valid).expect(201)).body as ApiSuccess<User>
      expect((await googleSignedIn()).user).toMatchObject({ id: user.id, googleId: 'google-ada', emailVerifiedAt: expect.any(String) })
      expect((await login({ email: valid.email, password: valid.password }).expect(401)).body).toEqual(errorOf('PASSWORD_NOT_SET'))
    })

    it('fails, back in the web app, when the sign-in did not start in this browser or the user said no', async () => {
      const { google, pair } = await start()
      const state = google.searchParams.get('state')!

      expect(await callback({ code: 'google-code', state })).toEqual({ error: 'GOOGLE_SIGN_IN_FAILED' })
      expect(await callback({ code: 'google-code', state: 'forged' }, pair)).toEqual({ error: 'GOOGLE_SIGN_IN_FAILED' })
      expect(await callback({ error: 'access_denied', state }, pair)).toEqual({ error: 'GOOGLE_SIGN_IN_FAILED' })
      expect(tokenRequest).toBeUndefined()
    })

    it('refuses an unverified Google address, an email linked to another Google account, and a deactivated account', async () => {
      const { user } = await googleSignedIn()

      expect(await throughGoogle({ sub: 'google-grace', email: 'grace@example.com', emailVerified: false })).toEqual({ error: 'GOOGLE_SIGN_IN_FAILED' })
      expect(await throughGoogle({ sub: 'google-impostor' })).toEqual({ error: 'GOOGLE_ACCOUNT_CONFLICT' })
      await deactivate(user.id)
      expect(await throughGoogle()).toEqual({ error: 'ACCOUNT_DEACTIVATED' })
    })

    describe('linking from the settings', () => {
      /**
       * Asks to link a Google account, as the settings page does.
       *
       * @param accessToken The signed-in user's access token.
       * @returns The link cookie's `name=value` pair.
       */
      const startLink = async (accessToken: string): Promise<string> => {
        const res = await signedIn(accessToken, '/auth/google/link').expect(200)
        const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith(`${GOOGLE_LINK_COOKIE}=`))!
        expect(cookie).toContain('HttpOnly')
        return cookie.split(';')[0]!
      }

      /**
       * Goes through Google to link, as the browser does after {@link startLink}.
       *
       * @param link The link cookie pair.
       * @param changes What differs from {@link adaOnGoogle}.
       * @returns What the web app gets in the URL fragment.
       */
      const linkThroughGoogle = async (link: string, changes: Partial<GoogleProfile> = {}) => {
        googleAnswers = { ...adaOnGoogle, ...changes }
        const { google, pair } = await start('?link=1', link)
        return callback({ code: 'google-code', state: google.searchParams.get('state')! }, `${pair}; ${link}`)
      }

      it('links a Google account with another email to the signed-in user', async () => {
        const { user, accessToken } = await registered()

        expect(await linkThroughGoogle(await startLink(accessToken), { sub: 'google-ada-work', email: 'ada@work.example' })).toEqual({ linked: '1' })
        expect(((await me(accessToken).expect(200)).body as ApiSuccess<User>).data.googleId).toBe('google-ada-work')
        expect((await googleSignedIn({ sub: 'google-ada-work', email: 'ada@work.example' })).user.id).toBe(user.id)
      })

      it('refuses a Google account linked to someone else', async () => {
        await googleSignedIn({ sub: 'google-grace', email: 'grace@example.com' })
        const { accessToken } = await registered()

        expect(await linkThroughGoogle(await startLink(accessToken), { sub: 'google-grace', email: 'grace@example.com' })).toEqual({ error: 'GOOGLE_ACCOUNT_CONFLICT' })
      })

      it('drops a pending link when a sign-in starts without ?link=1', async () => {
        const { accessToken } = await registered()
        const link = await startLink(accessToken)

        const { cookies } = await start('', link)
        expect(cookies.find((c) => c.startsWith(`${GOOGLE_LINK_COOKIE}=;`))).toContain('Expires=Thu, 01 Jan 1970')
      })

      it('needs a signed-in user', async () => {
        await post('/auth/google/link', {}).expect(401)
      })
    })

    describe('unlinking (DELETE /auth/google)', () => {
      it('unlinks Google from an account with a password', async () => {
        await registered()
        const { accessToken } = await googleSignedIn()

        expect(((await signedInDelete(accessToken, '/auth/google').expect(200)).body as ApiSuccess<User>).data.googleId).toBeNull()
        await login({ email: valid.email, password: valid.password }).expect(200)
      })

      it('refuses an account without a password, which could no longer sign in', async () => {
        const { accessToken } = await googleSignedIn()
        expect((await signedInDelete(accessToken, '/auth/google').expect(401)).body.error.code).toBe('PASSWORD_NOT_SET')
      })
    })

    describe('an account without a password', () => {
      it('is told to use Google at sign-in, and emailed a link to choose a password', async () => {
        await googleSignedIn()

        expect((await login({ email: valid.email, password: 'anything at all' }).expect(401)).body).toEqual(errorOf('PASSWORD_NOT_SET'))
        await reset(await resetTokenTo(valid.email, 'Set your password'), valid.password).expect(200)

        await login({ email: valid.email, password: valid.password }).expect(200)
        await googleSignedIn()
      })

      it('gets the "set your password" email from forgot-password too', async () => {
        await googleSignedIn()
        await forgot(valid.email).expect(200)
        await resetTokenTo(valid.email, 'Set your password')
      })

      it("can't change a password it doesn't have", async () => {
        const { accessToken } = await googleSignedIn()
        const res = await signedIn(accessToken, '/auth/change-password', { currentPassword: 'anything', password: 'a brand new passphrase' }).expect(401)
        expect(res.body.error.code).toBe('PASSWORD_NOT_SET')
      })
    })
  })

  describe('POST /auth/change-password', () => {
    const newPassword = 'a brand new passphrase'
    const change = (accessToken: string, currentPassword: string, password = newPassword) => signedIn(accessToken, '/auth/change-password', { currentPassword, password })

    it('sets the new password, and this device stays signed in', async () => {
      const { accessToken, refreshToken } = await registered()
      const { data } = (await change(accessToken, valid.password).expect(200)).body as ApiSuccess<User>

      expect(data.email).toBe(valid.email)
      await me(accessToken).expect(200)
      await refresh(refreshToken).expect(200)
      await login({ email: valid.email, password: valid.password }).expect(401)
      await login({ email: valid.email, password: newPassword }).expect(200)
    })

    it('signs the other devices out at once', async () => {
      const first = await registered()
      const second = (await login({ email: valid.email, password: valid.password }).expect(200)).body.data as AuthResponse
      await change(first.accessToken, valid.password).expect(200)

      expect((await me(second.accessToken).expect(401)).body).toEqual(errorOf('UNAUTHORIZED'))
      await refresh(second.refreshToken).expect(401)
      await me(first.accessToken).expect(200)
    })

    it('emails the user that their password was changed', async () => {
      const { accessToken } = await registered()
      await change(accessToken, valid.password).expect(200)
      await mailTo(valid.email, 'Your password was changed')
    })

    it('refuses a wrong current password, and keeps the password and the sessions', async () => {
      const { accessToken, refreshToken } = await registered()
      mailbox.sent = []

      expect((await change(accessToken, 'not my password').expect(400)).body).toEqual(errorOf('WRONG_PASSWORD'))
      await login({ email: valid.email, password: valid.password }).expect(200)
      await refresh(refreshToken).expect(200)
      await settle()
      expect(mailbox.sent).toEqual([])
    })

    it('refuses a new password that breaks the rules, a deactivated account, and no token', async () => {
      const { user, accessToken } = await registered()
      const res = await change(accessToken, valid.password, 'short').expect(400)
      expect(res.body.error.issues.map((i: { path: string }) => i.path)).toEqual(['password'])

      await deactivate(user.id)
      expect((await change(accessToken, valid.password).expect(403)).body).toEqual(errorOf('ACCOUNT_DEACTIVATED'))
      await post('/auth/change-password', { currentPassword: valid.password, password: newPassword }).expect(401)
    })
  })

  describe('POST /auth/delete-account', () => {
    const remove = (accessToken: string, password: string) => signedIn(accessToken, '/auth/delete-account', { password })

    it('deletes the account and its sessions, emails the user, and frees the address', async () => {
      const { accessToken, refreshToken } = await registered()
      const grace = await registered({ ...valid, email: 'grace@example.com' })
      await remove(accessToken, valid.password).expect(200)

      await mailTo(valid.email, 'Your account was deleted')
      await me(accessToken).expect(401)
      await refresh(refreshToken).expect(401)
      expect(await db.query('select email from users')).toEqual([{ email: 'grace@example.com' }])
      await me(grace.accessToken).expect(200)
      await register(valid).expect(201)
    })

    it('refuses a wrong password, an admin and no token, and keeps the account', async () => {
      const { user, accessToken } = await registered()
      expect((await remove(accessToken, 'not my password').expect(400)).body).toEqual(errorOf('WRONG_PASSWORD'))
      await post('/auth/delete-account', { password: valid.password }).expect(401)

      await db.query("update users set role = 'admin' where id = $1", [user.id])
      expect((await remove(accessToken, valid.password).expect(403)).body.error.code).toBe('FORBIDDEN')
      await me(accessToken).expect(200)
    })

    it('asks an account without a password to choose one first', async () => {
      const { accessToken } = await registered()
      await db.query('update users set password = null')
      expect((await remove(accessToken, 'anything').expect(401)).body.error.code).toBe('PASSWORD_NOT_SET')
    })
  })

  describe('Deactivation (/users/:id/deactivate, /users/:id/reactivate)', () => {
    /**
     * Registers an admin: registers, then gets the role straight in the database, and signs in again.
     *
     * @returns The admin's access token.
     */
    const admin = async (): Promise<string> => {
      const { user } = await registered({ ...valid, email: 'grace@example.com' })
      await db.query("update users set role = 'admin', abilities = $2 where id = $1", [user.id, ROLE_ABILITIES.admin])
      return ((await login({ email: user.email, password: valid.password }).expect(200)).body as ApiSuccess<AuthResponse>).data.accessToken
    }

    it('deactivates an account and signs it out everywhere at once, then reactivates it', async () => {
      const { user, accessToken, refreshToken } = await registered()
      const token = await admin()

      const { data } = (await signedIn(token, `/users/${user.id}/deactivate`).expect(200)).body as ApiSuccess<User>
      expect(data).toMatchObject({ id: user.id, isActive: false })
      expect((await me(accessToken).expect(403)).body).toEqual(errorOf('ACCOUNT_DEACTIVATED'))
      await refresh(refreshToken).expect(401)
      expect((await login({ email: valid.email, password: valid.password }).expect(403)).body).toEqual(errorOf('ACCOUNT_DEACTIVATED'))

      expect((await signedIn(token, `/users/${user.id}/reactivate`).expect(200)).body.data).toMatchObject({ id: user.id, isActive: true })
      await login({ email: valid.email, password: valid.password }).expect(200)
    })

    it('needs the user:mod ability', async () => {
      const { user, accessToken } = await registered()
      expect((await signedIn(accessToken, `/users/${user.id}/deactivate`).expect(403)).body).toEqual(errorOf('FORBIDDEN'))
      await post(`/users/${user.id}/deactivate`, {}).expect(401)
    })

    it("refuses the admin's own account, an unknown user and a bad id", async () => {
      const token = await admin()
      const { sub } = app.get(JwtService).decode<{ sub: string }>(token)

      await signedIn(token, `/users/${sub}/deactivate`).expect(403)
      expect((await signedIn(token, '/users/999999/deactivate').expect(404)).body.error.code).toBe('NOT_FOUND')
      expect((await signedIn(token, '/users/999999/reactivate').expect(404)).body.error.code).toBe('NOT_FOUND')
      await signedIn(token, '/users/abc/deactivate').expect(400)
    })
  })

  describe('Sessions (/auth/sessions)', () => {
    /**
     * Signs Ada in again, from another device.
     *
     * @param userAgent The device's `User-Agent` header.
     * @returns What sign-in answered.
     */
    const signInFrom = async (userAgent: string): Promise<AuthResponse> => ((await login({ email: valid.email, password: valid.password }).set('User-Agent', userAgent).expect(200)).body as ApiSuccess<AuthResponse>).data
    const sessions = async (accessToken: string) => ((await signedInGet(accessToken, '/auth/sessions').expect(200)).body as ApiSuccess<Session[]>).data

    it('lists the devices, the most recently used first, with where they sign in from', async () => {
      await registered()
      const phone = await signInFrom('Phone/1.0')

      const list = await sessions(phone.accessToken)
      expect(list).toHaveLength(2)
      expect(list[0]).toMatchObject({ id: expect.any(Number), userAgent: 'Phone/1.0', ip: expect.any(String), current: true })
      expect(list[1]).toMatchObject({ current: false })
    })

    it('keeps one session across refreshes, and records the last use', async () => {
      const laptop = await registered()
      const phone = await signInFrom('Phone/1.0')
      const { data } = (await refresh(laptop.refreshToken).set('User-Agent', 'Laptop/2.0').expect(200)).body as ApiSuccess<AuthResponse>

      const list = await sessions(phone.accessToken)
      expect(list.map((session) => session.userAgent)).toEqual(['Laptop/2.0', 'Phone/1.0'])
      expect((await sessions(data.accessToken))[0]).toMatchObject({ current: true })
    })

    it("signs one device out at once, and only one of the user's own", async () => {
      const laptop = await registered()
      const phone = await signInFrom('Phone/1.0')
      const grace = await registered({ ...valid, email: 'grace@example.com' })
      const laptopSession = (await sessions(laptop.accessToken)).find((session) => session.current)!

      expect((await signedInDelete(grace.accessToken, `/auth/sessions/${laptopSession.id}`).expect(404)).body.error.code).toBe('NOT_FOUND')
      await signedInDelete(phone.accessToken, `/auth/sessions/${laptopSession.id}`).expect(200)

      expect((await me(laptop.accessToken).expect(401)).body).toEqual(errorOf('UNAUTHORIZED'))
      await refresh(laptop.refreshToken).expect(401)
      await me(phone.accessToken).expect(200)
      expect(await sessions(phone.accessToken)).toHaveLength(1)
    })

    it('are deleted with their tokens by the hourly task once expired, and only they', async () => {
      const first = await registered()
      const second = await signInFrom('Phone/1.0')
      await db.query("update user_sessions set expires_at = now() - interval '1 minute' where id = (select session_id from user_tokens where token_hash = $1)", [hashToken(first.refreshToken)])
      await me(first.accessToken).expect(401)

      await app.get(UsersTasks).deleteExpiredSessions()
      expect(await storedTokens()).toEqual([hashToken(second.refreshToken)])
      expect(await db.query('select id from user_sessions')).toHaveLength(1)
    })
  })

  describe('Accounts never verified', () => {
    it('are deleted by the daily task once older than AUTH_UNVERIFIED_TTL, and only they', async () => {
      await register(valid).expect(201)
      await register({ ...valid, email: 'used@example.com' }).expect(201)
      await login({ email: 'used@example.com', password: valid.password }).expect(200)
      await register({ ...valid, email: 'fresh@example.com' }).expect(201)
      await registered({ ...valid, email: 'grace@example.com' })
      await db.query("update users set created_at = now() - interval '8 days' where email in ('ada@example.com', 'grace@example.com', 'used@example.com')")

      await app.get(UsersTasks).deleteUnverifiedUsers()
      const rows: { email: string }[] = await db.query('select email from users order by email')
      expect(rows.map((row) => row.email)).toEqual(['fresh@example.com', 'grace@example.com', 'used@example.com'])
    })

    it('are reminded once, two days before, when they are clients', async () => {
      await register(valid).expect(201)
      await register({ ...valid, email: 'fresh@example.com' }).expect(201)
      await register({ ...valid, email: 'owner@example.com', role: 'owner' }).expect(201)
      await registered({ ...valid, email: 'grace@example.com' })
      await settle()
      await db.query("update users set created_at = now() - interval '6 days', verification_email_sent_at = now() - interval '6 days' where email <> 'fresh@example.com'")
      mailbox.sent = []

      for (let day = 0; day < 2; day++) {
        await app.get(AuthTasks).remindUnverifiedClients()
        await cooldownOver()
      }
      expect(mailbox.sent.map(({ to, subject }) => [to, subject])).toEqual([[valid.email, 'Reminder: verify your email address']])
      await open(await verificationLinkTo(valid.email)).expect(200)
      expect((await login({ email: valid.email, password: valid.password }).expect(200)).body.data.user.emailVerifiedAt).toBeString()
    })
  })

  describe('POST /auth/logout', () => {
    it('ends the session: its refresh and access tokens stop working at once', async () => {
      const { accessToken, refreshToken } = await registered()
      await logout(refreshToken).expect(200)

      expect(await storedTokens()).toEqual([])
      await refresh(refreshToken).expect(401)
      await me(accessToken).expect(401)
    })

    it('accepts a token that is unknown or already signed out', async () => {
      const { refreshToken } = await registered()
      await logout(refreshToken).expect(200)
      await logout(refreshToken).expect(200)
      await logout('not-a-token').expect(200)
    })
  })

  describe('POST /auth/logout-all', () => {
    const logoutAll = (accessToken?: string) => {
      const req = request(app.getHttpServer()).post('/auth/logout-all')
      return accessToken ? req.set('Authorization', `Bearer ${accessToken}`) : req
    }

    it('ends every session of the user at once, and only theirs', async () => {
      const first = await registered()
      const second = (await login({ email: valid.email, password: valid.password }).expect(200)).body.data as AuthResponse
      const other = await registered({ ...valid, email: 'grace@example.com' })

      await logoutAll(first.accessToken).expect(200)

      await refresh(first.refreshToken).expect(401)
      await refresh(second.refreshToken).expect(401)
      await me(second.accessToken).expect(401)
      await refresh(other.refreshToken).expect(200)
    })

    it('requires a token', async () => {
      const res = await logoutAll().expect(401)
      expect(res.body).toEqual(errorOf('UNAUTHORIZED'))
    })
  })

  describe('GET /auth/me', () => {
    it("returns the signed-in user's profile, without its password", async () => {
      const { user, accessToken } = await registered({ ...valid, role: 'owner' })
      const res = await me(accessToken).expect(200)
      expect(res.body.data).toEqual(user)
      expect(JSON.stringify(res.body)).not.toContain('argon2')
    })

    it('requires a token', async () => {
      const res = await me().expect(401)
      expect(res.body).toEqual(errorOf('UNAUTHORIZED'))
    })

    it('answers a deactivated account with ACCOUNT_DEACTIVATED, and a deleted one with UNAUTHORIZED', async () => {
      const { user, accessToken } = await registered()

      await deactivate(user.id)
      expect((await me(accessToken).expect(403)).body).toEqual(errorOf('ACCOUNT_DEACTIVATED'))

      await db.query('delete from users where id = $1', [user.id])
      expect((await me(accessToken).expect(401)).body).toEqual(errorOf('UNAUTHORIZED'))
    })
  })
})
