import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { getStorageToken } from '@nestjs/throttler'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import { USER_ROLES, userSchema } from '@bookie/kit'
import type { UserRole } from '@bookie/kit'

import { AppModule } from '@/app.module'
import { UsersService } from '@/modules/users/users.service'

/**
 * The password of every account the tests create.
 */
const PASSWORD = 'correct horse battery'

/**
 * Rate-limit storage that never blocks: the tests sign in more often than the limit allows.
 */
const unlimited = { increment: async () => ({ totalHits: 1, timeToExpire: 60, isBlocked: false, timeToBlockExpire: 0 }) }

describe('PATCH /users/me (e2e)', () => {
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

  const login = (email: string) => request(app.getHttpServer()).post('/auth/login').send({ email, password: PASSWORD }).expect(200)

  /**
   * Creates a verified account and signs it in.
   *
   * @param role The account's role.
   * @returns The account's address, and `send`, which sends a request as them.
   */
  const signedInAs = async (role: UserRole) => {
    const email = `${role}@example.com`
    const { id } = await app.get(UsersService).create({ email, password: PASSWORD, firstName: 'Ada', lastName: 'Lovelace', role })
    await db.query('update users set email_verified_at = now() where id = $1', [id])
    const { body } = await login(email)
    const send = (method: 'get' | 'post' | 'patch', path: string, data?: object) => request(app.getHttpServer())[method](path).set('Authorization', `Bearer ${body.data.accessToken}`).send(data)
    return { email, send }
  }

  //#endregion

  it('lets every role change their own profile, and no one else', async () => {
    for (const role of USER_ROLES) {
      const { send } = await signedInAs(role)
      const before = (await send('get', '/auth/me').expect(200)).body.data
      const after = (await send('patch', '/users/me', { firstName: ` ${role} ` }).expect(200)).body.data
      expect(userSchema.strict().safeParse(after).success).toBe(true)
      expect(after).toEqual({ ...before, firstName: role, updatedAt: after.updatedAt })
      expect((await send('get', '/auth/me').expect(200)).body.data).toEqual(after)
    }
    const names: { first_name: string }[] = await db.query('select first_name from users order by id')
    expect(names.map(({ first_name }) => first_name)).toEqual([...USER_ROLES])
  })

  it('changes only the fields sent, and keeps the password', async () => {
    const { email, send } = await signedInAs('client')
    const avatarUrl = 'https://example.com/ada.png'
    await send('patch', '/users/me', { avatarUrl }).expect(200)
    expect((await send('patch', '/users/me', { lastName: 'Byron' }).expect(200)).body.data).toMatchObject({ firstName: 'Ada', lastName: 'Byron', avatarUrl })
    expect((await send('patch', '/users/me', {}).expect(200)).body.data).toMatchObject({ firstName: 'Ada', lastName: 'Byron', avatarUrl })
    expect((await send('patch', '/users/me', { avatarUrl: null }).expect(200)).body.data).toMatchObject({ lastName: 'Byron', avatarUrl: null })
    await login(email)
  })

  it('rejects invalid values, and the fields that have their own flow', async () => {
    const { send } = await signedInAs('client')
    const before = (await send('get', '/auth/me').expect(200)).body.data
    for (const bad of [{ firstName: ' ' }, { lastName: null }, { lastName: 'a'.repeat(101) }, { avatarUrl: 'ada.png' }, { avatarUrl: 'javascript:alert(1)' }, { email: 'new@example.com' }, { password: 'another password' }, { role: 'admin' }, { abilities: ['user:mod'] }, { plan: 'enterprise' }, { firstName: 'Eve', isActive: false }]) {
      expect((await send('patch', '/users/me', bad).expect(400)).body.error.code, JSON.stringify(bad)).toBe('VALIDATION_FAILED')
    }
    expect((await send('get', '/auth/me').expect(200)).body.data).toEqual(before)
  })

  it('needs a token, and leaves the other routes to admins', async () => {
    await request(app.getHttpServer()).patch('/users/me').send({ firstName: 'Eve' }).expect(401)
    const { send } = await signedInAs('owner')
    await send('patch', '/users/1/plan', { plan: 'enterprise' }).expect(403)
    await send('post', '/users/1/deactivate').expect(403)
  })
})
