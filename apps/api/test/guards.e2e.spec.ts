import { randomUUID } from 'node:crypto'

import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { Controller, Get } from '@nestjs/common'
import type { INestApplication } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { API_ERRORS } from '@bookie/kit'
import type { Ability, ApiError, AuthUser, UserRole } from '@bookie/kit'

import { AppModule } from '@/app.module'
import { Abilities } from '@/common/decorators/abilities.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { OptionalAuth } from '@/common/decorators/optional-auth.decorator'
import { Public } from '@/common/decorators/public.decorator'
import { Roles } from '@/common/decorators/roles.decorator'

/**
 * Test-only routes, one per decorator.
 */
@Controller('guarded')
class GuardedController {
  @Public()
  @Get('public')
  open() {
    return 'open'
  }

  @OptionalAuth()
  @Get('optional')
  optional(@CurrentUser() user?: AuthUser) {
    return user?.role ?? 'visitor'
  }

  @Get('signed-in')
  signedIn(@CurrentUser() user: AuthUser) {
    return user
  }

  @Roles('owner', 'manager')
  @Get('managers')
  managers() {
    return 'managers'
  }

  @Abilities('staff:view', 'staff:delete')
  @Get('staff-removal')
  staffRemoval() {
    return 'staff-removal'
  }
}

/**
 * Every route of a controller under `@Roles()`, one of them narrowed again.
 */
@Roles('admin')
@Controller('admin')
class AdminController {
  @Get()
  dashboard() {
    return 'admin'
  }

  @Roles('admin', 'owner')
  @Get('shared')
  shared() {
    return 'shared'
  }
}

describe('Guards: @Public, @CurrentUser, @Roles, @Abilities (e2e)', () => {
  let app: INestApplication<App>
  let jwt: JwtService
  let db: DataSource

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [GuardedController, AdminController],
    }).compile()
    app = moduleRef.createNestApplication({ logger: false })
    await app.init()
    jwt = app.get(JwtService)
    db = app.get(DataSource)
  })

  afterAll(async () => {
    await app.close()
  })

  /**
   * An access token, as sign-in gives it, for a new user with a session.
   * The user is written straight to the database, with exactly these abilities: the API reads them
   * from there on every request, not from the token.
   *
   * @param role The user's role.
   * @param abilities The user's abilities; none unless given.
   * @param expiresIn Seconds until it expires; 15 minutes unless given.
   * @returns The signed token.
   */
  const token = async (role: UserRole, abilities: Ability[] = [], expiresIn = 900) => {
    const [user] = (await db.query("insert into users (email, first_name, last_name, role, abilities, email_verified_at) values ($1, 'Grace', 'Hopper', $2, $3, now()) returning id", [`${randomUUID()}@guards.test`, role, abilities])) as { id: number }[]
    const [session] = (await db.query("insert into user_sessions (user_id, last_used_at, expires_at) values ($1, now(), now() + interval '1 day') returning id", [user!.id])) as { id: number }[]
    return jwt.sign({ sub: String(user!.id), sid: session!.id, role, abilities, purpose: 'access' }, { expiresIn })
  }

  /**
   * Sends a `GET` request.
   *
   * @param path The route.
   * @param accessToken Sent as a Bearer token, if given.
   * @returns The request, ready for `expect`.
   */
  const get = (path: string, accessToken?: string) => {
    const req = request(app.getHttpServer()).get(path)
    return accessToken ? req.set('Authorization', `Bearer ${accessToken}`) : req
  }

  /**
   * The error body the API answers with a code and its default message.
   *
   * @param code The error code.
   * @returns The whole body, as the API sends it.
   */
  const errorOf = (code: 'UNAUTHORIZED' | 'TOKEN_EXPIRED' | 'FORBIDDEN'): ApiError => ({
    success: false,
    error: { status: API_ERRORS[code].status, code, message: API_ERRORS[code].message },
  })

  describe('AuthJwtGuard', () => {
    it('lets anyone through a @Public() route', async () => {
      return get('/guarded/public').expect(200)
    })

    it('takes a visitor on an @OptionalAuth() route, and checks the token of anyone else', async () => {
      expect((await get('/guarded/optional').expect(200)).body.data).toBe('visitor')
      expect((await get('/guarded/optional', await token('client')).expect(200)).body.data).toBe('client')
      await get('/guarded/optional', await token('client', [], -1)).expect(401).expect(errorOf('TOKEN_EXPIRED'))
    })

    it('refuses a request without a token', async () => {
      return get('/guarded/signed-in').expect(401).expect(errorOf('UNAUTHORIZED'))
    })

    it('refuses a token signed with another secret', async () => {
      const forged = new JwtService({ secret: 'x'.repeat(32) }).sign({ sub: '7', role: 'admin', abilities: [], purpose: 'access' })
      return get('/guarded/signed-in', forged).expect(401).expect(errorOf('UNAUTHORIZED'))
    })

    it('refuses an unsigned token (alg: none)', async () => {
      const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url')
      const unsigned = `${encode({ alg: 'none', typ: 'JWT' })}.${encode({ sub: '7', role: 'admin', abilities: [], purpose: 'access' })}.`
      return get('/guarded/signed-in', unsigned).expect(401).expect(errorOf('UNAUTHORIZED'))
    })

    it('refuses a refresh token, even signed with the access secret', async () => {
      const refresh = jwt.sign({ sub: '7', role: 'admin', abilities: [], purpose: 'refresh' })
      return get('/guarded/signed-in', refresh).expect(401).expect(errorOf('UNAUTHORIZED'))
    })

    it('answers an expired token with TOKEN_EXPIRED', async () => {
      return get('/guarded/signed-in', await token('client', [], -10)).expect(401).expect(errorOf('TOKEN_EXPIRED'))
    })

    it('gives the route the signed-in user (@CurrentUser)', async () => {
      const res = await get('/guarded/signed-in', await token('owner', ['staff:view'])).expect(200)
      expect(res.body.data).toEqual({ id: expect.any(Number), sessionId: expect.any(Number), role: 'owner', abilities: ['staff:view'] })
    })
  })

  describe('RolesGuard', async () => {
    it('lets a listed role through', async () => {
      return get('/guarded/managers', await token('manager')).expect(200)
    })

    it('refuses a role that is not listed', async () => {
      return get('/guarded/managers', await token('staff')).expect(403).expect(errorOf('FORBIDDEN'))
    })

    it('applies @Roles on a controller to each of its routes', async () => {
      await get('/admin', await token('admin')).expect(200)
      await get('/admin', await token('owner')).expect(403)
    })

    it('lets @Roles on a method replace the controller one', async () => {
      return get('/admin/shared', await token('owner')).expect(200)
    })
  })

  describe('AbilitiesGuard', async () => {
    it('lets a user with every listed ability through', async () => {
      return get('/guarded/staff-removal', await token('owner', ['staff:view', 'staff:mod', 'staff:delete'])).expect(200)
    })

    it('refuses a user missing one of them', async () => {
      return get('/guarded/staff-removal', await token('manager', ['staff:view', 'staff:mod']))
        .expect(403)
        .expect(errorOf('FORBIDDEN'))
    })
  })
})
