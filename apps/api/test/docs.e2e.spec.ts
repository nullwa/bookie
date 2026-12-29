import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'

import * as kit from '@bookie/kit'

import { AppModule } from '@/app.module'
import { setupDocs } from '@/config/docs.config'
import { SEED_EMAIL_DOMAIN, SEED_PASSWORD } from '@/database/seeds/users.seed'

describe('API docs (e2e)', () => {
  let app: INestApplication<App>

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication({ logger: false })
    setupDocs(app)
    await app.init()
  })

  afterAll(async () => {
    await app.close()
  })

  const openapi = async () => (await request(app.getHttpServer()).get('/docs/openapi.json').expect(200)).body

  it('serves the Scalar reference page at /docs', async () => {
    const res = await request(app.getHttpServer()).get('/docs').expect(200)
    expect(res.headers['content-type']).toContain('text/html')
    expect(res.text).toContain('/docs/openapi.json')
    expect(res.text).toMatch(/"hideModels": ?true/)
  })

  it('lists every route', async () => {
    const { paths } = await openapi()
    expect(Object.keys(paths).sort()).toEqual(['/auth/change-password', '/auth/delete-account', '/auth/forgot-password', '/auth/google', '/auth/google/callback', '/auth/google/link', '/auth/login', '/auth/logout', '/auth/logout-all', '/auth/me', '/auth/refresh', '/auth/register', '/auth/resend-verification', '/auth/reset-password', '/auth/sessions', '/auth/sessions/{id}', '/auth/verify-email', '/availability', '/availability/blocked', '/availability/blocked/{id}', '/availability/hours', '/bookings', '/bookings/{id}', '/bookings/{id}/attendance', '/bookings/{id}/cancel', '/bookings/{id}/confirm', '/businesses', '/businesses/mine', '/businesses/mine/{id}', '/businesses/mine/{id}/customers', '/businesses/mine/{id}/customers/{customerId}/block', '/businesses/mine/{id}/customers/{customerId}/unblock', '/businesses/mine/{id}/logo', '/businesses/mine/{id}/pause', '/businesses/mine/{id}/photos', '/businesses/mine/{id}/photos/{photoId}', '/businesses/mine/{id}/resume', '/businesses/{slug}', '/dev/seed', '/resources', '/resources/types', '/resources/types/{id}', '/resources/types/{id}/approve', '/resources/{id}', '/services', '/services/{id}', '/staff', '/staff/me', '/staff/{id}', '/staff/{id}/deactivate', '/staff/{id}/reactivate', '/staff/{id}/reset-password', '/users', '/users/me', '/users/me/avatar', '/users/{id}/deactivate', '/users/{id}/plan', '/users/{id}/reactivate'])
  })

  it('describes the request bodies from their Zod schemas', async () => {
    const { paths, components } = await openapi()
    expect(paths['/auth/login'].post.requestBody.content['application/json'].schema).toEqual({ $ref: '#/components/schemas/LoginDto' })

    const login = components.schemas.LoginDto
    expect(login.required.sort()).toEqual(['email', 'password'])
    expect(login.properties.password).toEqual({ type: 'string', minLength: 1, maxLength: 128 })
    expect(login.additionalProperties).toBe(false)
    // A field with a default is optional for the client.
    expect(components.schemas.RegisterDto.required).not.toContain('role')
    expect(components.schemas.RegisterDto.properties.role.enum).toEqual(['client', 'owner'])
  })

  it('gives every request body a fake example that passes its own validation', async () => {
    const { components } = await openapi()
    const dtos = Object.entries(kit).filter(([, value]) => kit.isZodDto(value))
    expect(dtos.length).toBeGreaterThan(0)

    for (const [name, dto] of dtos) {
      const { example } = components.schemas[name]
      expect(example, name).toBeDefined()
      expect(kit.isZodDto(dto) && dto.schema.safeParse(example).success, `${name}: ${JSON.stringify(example)}`).toBe(true)
    }
  })

  it('pre-fills login with a seeded account', async () => {
    const { components } = await openapi()
    expect(components.schemas.LoginDto.example).toEqual({ email: `client@${SEED_EMAIL_DOMAIN}`, password: SEED_PASSWORD })
  })

  it('requires a Bearer token, except on public routes', async () => {
    const { paths, components } = await openapi()
    expect(components.securitySchemes.bearer).toMatchObject({ type: 'http', scheme: 'bearer' })
    expect(paths['/auth/me'].get.security).toBeUndefined() // the document-wide requirement: a token
    expect(paths['/auth/login'].post.security).toEqual([{}]) // none
    expect(paths['/availability'].get.security).toHaveLength(2) // either
    expect(paths['/availability'].get.security).toEqual(expect.arrayContaining([{}, { bearer: [] }]))
  })

  /**
   * Every operation of the document.
   *
   * @param paths The document's `paths`.
   * @returns Each operation, with a name made of its method and path (e.g. `POST /auth/login`).
   */
  const operations = (paths: Record<string, Record<string, any>>) =>
    Object.entries(paths).flatMap(([path, item]) => Object.entries(item).map(([method, operation]) => ({ name: `${method.toUpperCase()} ${path}`, operation })))

  it('gives every route a summary and a description', async () => {
    for (const { name, operation } of operations((await openapi()).paths)) {
      expect(operation.summary, name).toBeString()
      expect(operation.description, name).toBeString()
    }
  })

  it('describes the success responses with the kit schemas, and fake examples that match them', async () => {
    const { paths } = await openapi()
    const login = paths['/auth/login'].post.responses['200'].content['application/json']
    expect(login.schema.properties.data.required.sort()).toEqual(['accessToken', 'refreshToken', 'user'])
    expect(kit.apiSuccessSchema(kit.authResponseSchema).safeParse(login.example).success).toBe(true)

    const me = paths['/auth/me'].get.responses['200'].content['application/json']
    expect(kit.apiSuccessSchema(kit.userSchema).safeParse(me.example).success).toBe(true)
    expect(paths['/auth/register'].post.responses['201']).toBeDefined()
    expect(paths['/auth/logout'].post.responses['200'].content['application/json'].example).toEqual({ success: true, data: null })
  })

  it('lists the errors of each route, with an example per code', async () => {
    const { paths } = await openapi()
    const codes = (operation: any, status: number) => Object.keys(operation.responses[status]?.content['application/json'].examples ?? {}).sort()

    const login = paths['/auth/login'].post
    expect(codes(login, 401)).toEqual(['INVALID_CREDENTIALS', 'PASSWORD_NOT_SET'])
    expect(codes(login, 403)).toEqual(['ACCOUNT_DEACTIVATED', 'EMAIL_NOT_VERIFIED'])
    expect(codes(login, 400)).toEqual(['VALIDATION_FAILED'])
    expect(login.responses['401'].content['application/json'].examples.INVALID_CREDENTIALS.value).toEqual({
      success: false,
      error: { status: 401, code: 'INVALID_CREDENTIALS', message: kit.API_ERRORS.INVALID_CREDENTIALS.message },
    })

    // A route that needs a token can also answer UNAUTHORIZED, TOKEN_EXPIRED and ACCOUNT_DEACTIVATED; one without a body never answers VALIDATION_FAILED.
    const me = paths['/auth/me'].get
    expect(codes(me, 401)).toEqual(['TOKEN_EXPIRED', 'UNAUTHORIZED'])
    expect(codes(me, 403)).toEqual(['ACCOUNT_DEACTIVATED'])
    expect(me.responses['400']).toBeUndefined()

    for (const { name, operation } of operations(paths)) {
      expect(codes(operation, 429), name).toEqual(['TOO_MANY_REQUESTS'])
      expect(codes(operation, 500), name).toEqual(['INTERNAL_ERROR'])
      expect(operation['x-api-errors'], name).toBeUndefined()
    }
  })

  it('answers with what the docs describe', async () => {
    const server = app.getHttpServer()
    const email = `docs-${Date.now()}@example.com`
    const register = await request(server).post('/auth/register').send({ email, password: SEED_PASSWORD, firstName: 'Ada', lastName: 'Lovelace', phone: `+216${String(Date.now()).slice(-8)}` }).expect(201)
    expect(kit.apiSuccessSchema(kit.userSchema).strict().safeParse(register.body).success).toBe(true)

    await app.get(DataSource).query('update users set email_verified_at = now() where email = $1', [email])
    const login = await request(server).post('/auth/login').send({ email, password: SEED_PASSWORD }).expect(200)
    expect(kit.apiSuccessSchema(kit.authResponseSchema).strict().safeParse(login.body).success).toBe(true)

    const me = await request(server).get('/auth/me').set('Authorization', `Bearer ${login.body.data.accessToken}`).expect(200)
    expect(kit.apiSuccessSchema(kit.userSchema).safeParse(me.body).success).toBe(true)

    const error = await request(server).post('/auth/login').send({ email: 'nope' }).expect(400)
    expect(kit.apiErrorSchema.safeParse(error.body).success).toBe(true)
  })
})
