import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types'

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
  })

  it('lists every route', async () => {
    const { paths } = await openapi()
    expect(Object.keys(paths).sort()).toEqual(['/auth/login', '/auth/logout', '/auth/me', '/auth/refresh', '/auth/register'])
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
  })
})
