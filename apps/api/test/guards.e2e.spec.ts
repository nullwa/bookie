import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { Controller, Get } from '@nestjs/common'
import type { INestApplication } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types'

import { API_ERRORS } from '@bookie/kit'
import type { Ability, ApiError, AuthUser, UserRole } from '@bookie/kit'

import { AppModule } from '@/app.module'
import { Abilities } from '@/common/decorators/abilities.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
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

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [GuardedController, AdminController],
    }).compile()
    app = moduleRef.createNestApplication({ logger: false })
    await app.init()
    jwt = app.get(JwtService)
  })

  afterAll(async () => {
    await app.close()
  })

  /**
   * An access token, as sign-in gives it.
   *
   * @param role The user's role.
   * @param abilities The user's abilities; none unless given.
   * @param expiresIn Seconds until it expires; 15 minutes unless given.
   * @returns The signed token.
   */
  const token = (role: UserRole, abilities: Ability[] = [], expiresIn = 900) =>
    jwt.sign({ sub: '7', role, abilities, purpose: 'access' }, { expiresIn })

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
    it('lets anyone through a @Public() route', () => {
      return get('/guarded/public').expect(200)
    })

    it('refuses a request without a token', () => {
      return get('/guarded/signed-in').expect(401).expect(errorOf('UNAUTHORIZED'))
    })

    it('refuses a token signed with another secret', () => {
      const forged = new JwtService({ secret: 'x'.repeat(32) }).sign({ sub: '7', role: 'admin', abilities: [], purpose: 'access' })
      return get('/guarded/signed-in', forged).expect(401).expect(errorOf('UNAUTHORIZED'))
    })

    it('refuses an unsigned token (alg: none)', () => {
      const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url')
      const unsigned = `${encode({ alg: 'none', typ: 'JWT' })}.${encode({ sub: '7', role: 'admin', abilities: [], purpose: 'access' })}.`
      return get('/guarded/signed-in', unsigned).expect(401).expect(errorOf('UNAUTHORIZED'))
    })

    it('refuses a refresh token, even signed with the access secret', () => {
      const refresh = jwt.sign({ sub: '7', role: 'admin', abilities: [], purpose: 'refresh' })
      return get('/guarded/signed-in', refresh).expect(401).expect(errorOf('UNAUTHORIZED'))
    })

    it('answers an expired token with TOKEN_EXPIRED', () => {
      return get('/guarded/signed-in', token('client', [], -10)).expect(401).expect(errorOf('TOKEN_EXPIRED'))
    })

    it('gives the route the signed-in user (@CurrentUser)', async () => {
      const res = await get('/guarded/signed-in', token('owner', ['staff:view'])).expect(200)
      expect(res.body.data).toEqual({ id: 7, role: 'owner', abilities: ['staff:view'] })
    })
  })

  describe('RolesGuard', () => {
    it('lets a listed role through', () => {
      return get('/guarded/managers', token('manager')).expect(200)
    })

    it('refuses a role that is not listed', () => {
      return get('/guarded/managers', token('staff')).expect(403).expect(errorOf('FORBIDDEN'))
    })

    it('applies @Roles on a controller to each of its routes', async () => {
      await get('/admin', token('admin')).expect(200)
      await get('/admin', token('owner')).expect(403)
    })

    it('lets @Roles on a method replace the controller one', () => {
      return get('/admin/shared', token('owner')).expect(200)
    })
  })

  describe('AbilitiesGuard', () => {
    it('lets a user with every listed ability through', () => {
      return get('/guarded/staff-removal', token('owner', ['staff:view', 'staff:mod', 'staff:delete'])).expect(200)
    })

    it('refuses a user missing one of them', () => {
      return get('/guarded/staff-removal', token('manager', ['staff:view', 'staff:mod']))
        .expect(403)
        .expect(errorOf('FORBIDDEN'))
    })
  })
})
