import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { Test } from '@nestjs/testing'
import type { INestApplication } from '@nestjs/common'
import request from 'supertest'
import type { App } from 'supertest/types'

import { AppModule } from '@/app.module'

describe('App (e2e)', () => {
  let app: INestApplication<App>

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()
    app = moduleRef.createNestApplication()
    await app.init()
  })

  afterAll(async () => {
    await app.close()
  })

  it('boots with a valid environment', () => {
    expect(app).toBeDefined()
  })

  it('answers unknown routes with 404', () => {
    return request(app.getHttpServer()).get('/does-not-exist').expect(404)
  })
})
