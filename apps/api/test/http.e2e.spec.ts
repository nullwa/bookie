import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { Body, Controller, Get, Post } from '@nestjs/common'
import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import type { App } from 'supertest/types'
import { DataSource } from 'typeorm'
import { z } from 'zod'

import { API_ERRORS, createZodDto } from '@bookie/kit'
import type { ApiError, ApiSuccess } from '@bookie/kit'

import { AppModule } from '@/app.module'
import { Public } from '@/common/decorators/public.decorator'
import { ApiException } from '@/common/exceptions/api.exception'

/**
 * A body to validate: a name and a positive age.
 */
class ProbeDto extends createZodDto(
  z.strictObject({ name: z.string().min(1), age: z.coerce.number().int().positive() })
) {}

/**
 * Test-only routes, mounted next to the real `AppModule`.
 * Public: sessions are tested in `guards.e2e.spec.ts`.
 */
@Public()
@Controller('probe')
class ProbeController {
  constructor(private readonly _dataSource: DataSource) {}

  @Get('db/duplicate')
  async duplicate() {
    // One transaction = one connection, so the temp table is visible to every statement.
    // It's dropped with the transaction: nothing is left in the database.
    await this._dataSource.transaction(async (tx) => {
      await tx.query('create temp table probe_unique (email text primary key) on commit drop')
      await tx.query("insert into probe_unique values ('ada@example.com')")
      await tx.query("insert into probe_unique values ('ada@example.com')")
    })
  }

  @Get('db/invalid-uuid')
  async invalidUuid() {
    await this._dataSource.query('select $1::uuid', ['not-a-uuid'])
  }

  @Get('db/wrapped')
  async wrapped() {
    try {
      await this._dataSource.query('select $1::uuid', ['not-a-uuid'])
    } catch (error) {
      throw new Error('Loading the booking failed', { cause: error })
    }
  }

  @Get()
  ok() {
    return { ok: true }
  }

  @Post()
  echo(@Body() body: ProbeDto) {
    return body
  }

  @Get('conflict')
  conflict() {
    throw new ApiException('CONFLICT', 'This email is already in use')
  }

  @Get('forbidden')
  forbidden() {
    throw new ApiException('FORBIDDEN')
  }

  @Get('boom')
  boom() {
    throw new Error('secret internal detail')
  }
}

describe('HTTP layer (e2e)', () => {
  let app: INestApplication<App>

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [ProbeController],
    }).compile()
    app = moduleRef.createNestApplication({ logger: false })
    await app.init()
  })

  afterAll(async () => {
    await app.close()
  })

  it('wraps what a controller returns as an ApiSuccess', () => {
    const expected: ApiSuccess<{ name: string; age: number }> = { success: true, data: { name: 'Ada', age: 36 } }
    return request(app.getHttpServer()).post('/probe').send({ name: 'Ada', age: '36' }).expect(201).expect(expected)
  })

  it('rejects an invalid body with the issues per field', async () => {
    const res = await request(app.getHttpServer()).post('/probe').send({ name: '', age: -1 }).expect(400)
    const { error }: ApiError = res.body
    expect(error.status).toBe(400)
    expect(error.code).toBe('VALIDATION_FAILED')
    expect(error.issues?.map((i) => i.path).sort()).toEqual(['age', 'name'])
  })

  it('rejects unknown fields', async () => {
    const res = await request(app.getHttpServer())
      .post('/probe')
      .send({ name: 'Ada', age: 36, role: 'business-owner' })
      .expect(400)
    expect(res.body.error.code).toBe('VALIDATION_FAILED')
  })

  it('answers malformed JSON as an ApiError', async () => {
    const res = await request(app.getHttpServer())
      .post('/probe')
      .set('Content-Type', 'application/json')
      .send('{"name":')
      .expect(400)
    expect(res.body.success).toBe(false)
    expect(res.body.error.code).toBe('BAD_REQUEST')
    expect(res.body.error.message).toBe(API_ERRORS.BAD_REQUEST.message)
  })

  it('answers an ApiException with its code, status and message', () => {
    const expected: ApiError = {
      success: false,
      error: { status: 409, code: 'CONFLICT', message: 'This email is already in use' },
    }
    return request(app.getHttpServer()).get('/probe/conflict').expect(409).expect(expected)
  })

  it('gives an ApiException without a message the default one of its code', () => {
    const expected: ApiError = {
      success: false,
      error: { status: 403, code: 'FORBIDDEN', message: API_ERRORS.FORBIDDEN.message },
    }
    return request(app.getHttpServer()).get('/probe/forbidden').expect(403).expect(expected)
  })

  it('answers a unique violation from Postgres as CONFLICT, without table or constraint names', async () => {
    const res = await request(app.getHttpServer()).get('/probe/db/duplicate').expect(409)
    const expected: ApiError = {
      success: false,
      error: { status: 409, code: 'CONFLICT', message: API_ERRORS.CONFLICT.message },
    }
    expect(res.body).toEqual(expected)
    expect(JSON.stringify(res.body)).not.toContain('probe_unique')
  })

  it('answers an invalid value rejected by Postgres as BAD_REQUEST', () => {
    const expected: ApiError = {
      success: false,
      error: { status: 400, code: 'BAD_REQUEST', message: API_ERRORS.BAD_REQUEST.message },
    }
    return request(app.getHttpServer()).get('/probe/db/invalid-uuid').expect(400).expect(expected)
  })

  it('finds the Postgres error even when another error wraps it', () => {
    const expected: ApiError = {
      success: false,
      error: { status: 400, code: 'BAD_REQUEST', message: API_ERRORS.BAD_REQUEST.message },
    }
    return request(app.getHttpServer()).get('/probe/db/wrapped').expect(400).expect(expected)
  })

  it('hides the details of unexpected errors', () => {
    const expected: ApiError = {
      success: false,
      error: { status: 500, code: 'INTERNAL_ERROR', message: API_ERRORS.INTERNAL_ERROR.message },
    }
    return request(app.getHttpServer()).get('/probe/boom').expect(500).expect(expected)
  })

  it('answers unknown routes as an ApiError', () => {
    const expected: ApiError = {
      success: false,
      error: { status: 404, code: 'NOT_FOUND', message: 'Cannot GET /does-not-exist' },
    }
    return request(app.getHttpServer()).get('/does-not-exist').expect(404).expect(expected)
  })

  // Last: it uses up this app's request budget. Guards only run on existing routes, so it calls one.
  it('rate-limits a client after 100 requests a minute', async () => {
    let res = await request(app.getHttpServer()).get('/probe')
    for (let i = 0; i < 100 && res.status !== 429; i++) {
      res = await request(app.getHttpServer()).get('/probe')
    }
    expect(res.status).toBe(429)
    expect(res.body.error.code).toBe('TOO_MANY_REQUESTS')
    expect(res.body.error.message).toBe(API_ERRORS.TOO_MANY_REQUESTS.message)
  })
})
