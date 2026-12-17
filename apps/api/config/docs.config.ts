import { faker } from '@faker-js/faker'
import type { INestApplication } from '@nestjs/common'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { apiReference } from '@scalar/nestjs-api-reference'
import type { Request, Response } from 'express'
import { z } from 'zod'

import * as kit from '@bookie/kit'

import { SEED_EMAIL_DOMAIN, SEED_PASSWORD } from '@/database/seeds/users.seed'
import { version } from '@/package.json'

/** Fake values for fields known by name. Any other field gets one from its type (see exampleOf). */
const EXAMPLE_FIELDS: Record<string, () => unknown> = {
  email: () => faker.internet.email({ provider: SEED_EMAIL_DOMAIN }).toLowerCase(),
  password: () => SEED_PASSWORD,
  firstName: () => faker.person.firstName(),
  lastName: () => faker.person.lastName(),
  avatarUrl: () => faker.image.avatar(),
  refreshToken: () => `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${faker.string.alphanumeric(80)}.${faker.string.alphanumeric(43)}`,
}

/** Whole examples that replace the generated one: login is pre-filled with a seeded account (`bun run db:seed`). */
const EXAMPLE_OVERRIDES: Record<string, object> = {
  LoginDto: { email: `client@${SEED_EMAIL_DOMAIN}`, password: SEED_PASSWORD },
}

/** A fake value that fits this JSON Schema: by field name when known, else by type, enum or bounds. */
function exampleOf(schema: z.core.JSONSchema._JSONSchema, field?: string): unknown {
  if (typeof schema !== 'object') return null
  if (field && EXAMPLE_FIELDS[field]) return EXAMPLE_FIELDS[field]()
  if (schema.enum) return schema.enum[0]

  switch (schema.type) {
    case 'object':
      return Object.fromEntries(Object.entries(schema.properties ?? {}).map(([key, value]) => [key, exampleOf(value, key)]))
    case 'array':
      return schema.items && !Array.isArray(schema.items) ? [exampleOf(schema.items)] : []
    case 'integer':
    case 'number':
      return faker.number.int({ min: schema.minimum ?? 1, max: schema.maximum ?? 100 })
    case 'boolean':
      return faker.datatype.boolean()
    default:
      return faker.lorem.word({ length: { min: schema.minLength ?? 3, max: schema.maxLength ?? 10 } })
  }
}

/**
 * Serves the API documentation: the OpenAPI document at /docs/openapi.json (for tools and client
 * generators), and Scalar's reference page, built from it, at /docs.
 * Call it before helmet: the page loads Scalar from a CDN, which helmet's Content-Security-Policy blocks.
 */
export function setupDocs(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Bookie API')
    .setDescription(`Send the access token from login as \`Authorization: Bearer <accessToken>\`. Every route needs it, except those marked as needing no authentication.\n\nThe examples are fake data. Run \`bun run db:seed\` to fill the database: every seeded account (e.g. \`client@${SEED_EMAIL_DOMAIN}\`, \`owner@${SEED_EMAIL_DOMAIN}\`) has the password \`${SEED_PASSWORD}\`.`)
    .setVersion(version)
    .addBearerAuth()
    .addSecurityRequirements('bearer')
    .build()
  const document = SwaggerModule.createDocument(app, config)

  // Request bodies are DTOs made from Zod schemas (@bookie/kit), whose fields Swagger can't see:
  // describe each one with its schema's JSON Schema, as a client sends it (defaults optional), and a
  // fake example that Scalar pre-fills. Seeded, so the examples are the same on every start.
  faker.seed(42)
  const schemas = ((document.components ??= {}).schemas ??= {})
  for (const [name, value] of Object.entries(kit)) {
    if (!kit.isZodDto(value)) continue
    const schema = z.toJSONSchema(value.schema, { target: 'openapi-3.0', io: 'input' })
    schemas[name] = { ...schema, example: EXAMPLE_OVERRIDES[name] ?? exampleOf(schema) } as (typeof schemas)[string]
  }

  app.getHttpAdapter().get('/docs/openapi.json', (_request: Request, response: Response) => response.json(document))
  app.use('/docs', apiReference({ url: '/docs/openapi.json', pageTitle: 'Bookie API' }))
}
