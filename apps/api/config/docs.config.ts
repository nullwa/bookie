import { faker } from '@faker-js/faker'
import type { INestApplication } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'
import { apiReference } from '@scalar/nestjs-api-reference'
import type { Request, Response } from 'express'
import { z } from 'zod'

import * as kit from '@bookie/kit'
import type { ApiErrorCode } from '@bookie/kit'

import type { Env } from '@/config/env.config'
import { SEED_EMAIL_DOMAIN, SEED_ENTERPRISE_EMAIL, SEED_PASSWORD } from '@/database/seeds/users.seed'
import { version } from '@/package.json'

/**
 * The introduction at the top of the docs page, in Markdown.
 */
const DESCRIPTION = `
The API of Bookie, the booking platform for service businesses.

## Getting started
1. **Fill the database**: send \`POST /dev/seed\` (Development, below). It updates the tables and creates fake accounts of every role, all with the password \`${SEED_PASSWORD}\`, with businesses, staff and services. Send it again whenever you want fresh data.
2. **Sign in**: send \`POST /auth/login\`, already filled with \`client@${SEED_EMAIL_DOMAIN}\`. Use \`admin@\`, \`owner@\`, \`manager@\` or \`staff@${SEED_EMAIL_DOMAIN}\` for the other roles, or \`${SEED_ENTERPRISE_EMAIL}\` for an owner with several businesses. Their email addresses are already verified; an account you register needs the link from its verification email first (caught by your SMTP sandbox, or written to the API's log when \`MAIL_HOST\` is empty).
3. **Authenticate**: copy the \`accessToken\` from the answer into *Authentication › Bearer*. Every request then sends it as \`Authorization: Bearer <accessToken>\`. Routes marked as needing no authentication work without it.

## Responses
Every answer has the same shape. A success is \`{ "success": true, "data": ... }\`. An error is \`{ "success": false, "error": { "status", "code", "message", "issues"? } }\`: switch on \`code\`, which is stable, and show \`message\`, which is written for people. \`issues\` lists the invalid fields of a \`VALIDATION_FAILED\`.

## Tokens
The access token is short-lived. Once a request answers \`TOKEN_EXPIRED\`, send the refresh token to \`POST /auth/refresh\` for a new pair. A refresh token works once: keep the new one. Sending a used one again still works for 30 seconds (two tabs refreshing together, a retry); after that it counts as a theft and ends the session.
`

//#region Examples

/**
 * Fake values for fields known by name.
 * Any other field gets one from its type (see {@link exampleOf}).
 */
const EXAMPLE_FIELDS: Record<string, () => unknown> = {
  email: () => faker.internet.email({ provider: SEED_EMAIL_DOMAIN }).toLowerCase(),
  password: () => SEED_PASSWORD,
  firstName: () => faker.person.firstName(),
  lastName: () => faker.person.lastName(),
  avatarUrl: () => faker.image.avatar(),
  logoUrl: () => `http://localhost:4000/uploads/${faker.string.uuid()}.png`,
  url: () => `http://localhost:4000/uploads/${faker.string.uuid()}.jpg`,
  googleId: () => faker.string.numeric(21),
  phone: () => `+216${faker.string.numeric(8)}`,
  resourceTypeId: () => null,
  timezone: () => 'Africa/Tunis',
  opensAt: () => '09:00',
  closesAt: () => '17:00',
  startsAt: () => `${nextWeek()}T13:00:00.000Z`,
  endsAt: () => `${nextWeek()}T14:00:00.000Z`,
  accessToken: () => fakeJwt(),
  refreshToken: () => fakeJwt(),
}

/**
 * Whole examples that replace the generated one, by DTO name.
 * Login is pre-filled with a seeded account. A blocked time is for a person or a resource, not both.
 */
const EXAMPLE_OVERRIDES: Record<string, object> = {
  LoginDto: { email: `client@${SEED_EMAIL_DOMAIN}`, password: SEED_PASSWORD },
  get ListBookingsDto() {
    return { businessId: 1, status: 'pending,confirmed', from: nextWeek(), to: nextWeek() }
  },
  get CreateBlockedTimeDto() {
    return { businessId: 1, staffId: null, resourceId: null, startsAt: nextWeek(), endsAt: nextWeek(), weekly: false, reason: 'Closed for works' }
  },
}

/**
 * The date in a week, so that examples aren't in the past.
 *
 * @returns The date, as `YYYY-MM-DD`.
 */
const nextWeek = () => new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)

/**
 * A fake token, shaped like a real JWT.
 *
 * @returns A random string in the `header.payload.signature` form.
 */
const fakeJwt = () => `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${faker.string.alphanumeric(80)}.${faker.string.alphanumeric(43)}`

/**
 * A fake value that fits a JSON Schema.
 * By field name when known ({@link EXAMPLE_FIELDS}), else by enum, format, type and bounds.
 *
 * @param schema The JSON Schema to fit.
 * @param field The name of the field it describes, if any.
 * @returns The fake value.
 */
function exampleOf(schema: z.core.JSONSchema._JSONSchema, field?: string): unknown {
  if (typeof schema !== 'object') return null
  if (field && EXAMPLE_FIELDS[field]) return EXAMPLE_FIELDS[field]()
  if (schema.enum) return faker.helpers.arrayElement(schema.enum)
  if (schema.format === 'date-time') return faker.date.recent().toISOString()
  if (schema.format === 'date') return faker.date.soon({ days: 30 }).toISOString().slice(0, 10)
  if (schema.format === 'email') return EXAMPLE_FIELDS.email!()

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
 * The JSON Schema of every error body (`ApiError`).
 */
const ERROR_SCHEMA = z.toJSONSchema(kit.apiErrorSchema, { target: 'openapi-3.0' })

/**
 * The error body the API answers with a code, as an example.
 *
 * @param code The error code.
 * @returns An OpenAPI example: the code's message as summary, and the body as value.
 */
const errorExample = (code: ApiErrorCode) => {
  const { status, message } = kit.API_ERRORS[code]
  const issues = code === 'VALIDATION_FAILED' ? [{ path: 'email', message: 'Invalid email address' }] : undefined
  return { summary: message, value: { success: false, error: { status, code, message, issues } } }
}

//#endregion

//#region Setup

/**
 * Serves the API documentation.
 * The OpenAPI document at `/docs/openapi.json` (for tools and client generators), and Scalar's
 * reference page, built from it, at `/docs`. Call it before helmet: the page loads Scalar from a CDN,
 * which helmet's Content-Security-Policy blocks.
 * Both are under the path of `API_URL`, if it has one.
 *
 * @param app The Nest app, before it listens.
 */
export function setupDocs(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Bookie API')
    .setDescription(DESCRIPTION.trim())
    .setVersion(version)
    .addTag(
      'Auth',
      'Accounts and tokens: register, verify the email address, sign in with a password or Google, link Google, change or reset the password, refresh, sessions (devices), sign out, the signed-in user, and deleting their account.'
    )
    .addTag('Users', "Change your own profile and picture. For those with the user:mod ability (admins have it), manage accounts: list, deactivate and reactivate them, and change an owner's plan.")
    .addTag(
      'Businesses',
      "Browse the businesses and see one's page, without signing in. And the signed-in owner's own: create, read and change them, with their logo and photos, set the rules for clients, pause them, and see or block their customers. The standard plan allows one, the enterprise plan any number."
    )
    .addTag('Staff', 'The people who work for a business: create their accounts, list them, change their role, reset their password, deactivate and delete them; and, for themselves, see where they work.')
    .addTag('Services', 'What a business offers: create, list, change and delete its services, and choose who performs each one, the owner included.')
    .addTag('Resources', "What customers book, with someone's time or instead of it: tables, rooms, courts... The types are the same for every business, kept by the admins; each business defines its own resources.")
    .addTag('Availability', 'When a service can be booked, and with whom, for anyone, signed in or not. And what decides it, for the people of a business: the weekly hours and the times blocked in its calendar.')
    .addTag('Bookings', 'Book a service, for yourself or, for the people of a business, for a customer. List, move, confirm and cancel bookings, say why, and say who came.')
    .addTag('Development', "Tools for development and staging. These routes don't exist in production.")
    .addBearerAuth()
    .addSecurityRequirements('bearer')
    .build()
  const document = SwaggerModule.createDocument(app, config)

  // Fake data seeded, so the examples are the same on every start.
  faker.seed(42)

  // Request bodies are DTOs made from Zod schemas (@bookie/kit), whose fields Swagger can't see:
  // describe each one with its schema's JSON Schema, as a client sends it (defaults optional), and a
  // fake example that Scalar pre-fills.
  const schemas = ((document.components ??= {}).schemas ??= {})
  for (const [name, value] of Object.entries(kit)) {
    if (!kit.isZodDto(value)) continue
    const schema = z.toJSONSchema(value.schema, { target: 'openapi-3.0', io: 'input' })
    schemas[name] = { ...schema, example: EXAMPLE_OVERRIDES[name] ?? exampleOf(schema) } as (typeof schemas)[string]
  }

  for (const pathItem of Object.values(document.paths)) {
    for (const operation of [pathItem.get, pathItem.post, pathItem.put, pathItem.patch, pathItem.delete] as ((typeof pathItem.get & { 'x-api-errors'?: ApiErrorCode[] }) | undefined)[]) {
      if (!operation) continue

      // A fake example for each success (@ApiDoc gives its schema).
      for (const response of Object.values(operation.responses)) {
        const content = response && 'content' in response ? response.content?.['application/json'] : undefined
        if (content?.schema) content.example = exampleOf(content.schema as z.core.JSONSchema._JSONSchema)
      }

      // The errors: the route's own (@ApiDoc), and those every route of its kind can answer.
      const errors = new Set<ApiErrorCode>(operation['x-api-errors'] ?? [])
      delete operation['x-api-errors']
      if (operation.requestBody) errors.add('VALIDATION_FAILED')
      const isPublic = operation.security?.length === 1 && Object.keys(operation.security[0]!).length === 0
      if (!isPublic) errors.add('UNAUTHORIZED').add('TOKEN_EXPIRED').add('ACCOUNT_DEACTIVATED')
      errors.add('TOO_MANY_REQUESTS').add('INTERNAL_ERROR')

      // One response per status, with an example per code (e.g. 401: INVALID_CREDENTIALS, UNAUTHORIZED).
      for (const code of errors) {
        const status = kit.API_ERRORS[code].status
        const response = (operation.responses[status] ??= { description: '', content: { 'application/json': { schema: ERROR_SCHEMA as object, examples: {} } } })
        if (!('content' in response)) continue
        response.description = response.description ? `${response.description}, ${code}` : code
        const content = response.content!['application/json']!
        content.examples = { ...content.examples, [code]: errorExample(code) }
      }
    }
  }

  const path = `${app.get<ConfigService<Env, true>>(ConfigService).get('API_PATH', { infer: true })}/docs`
  app.getHttpAdapter().get(`${path}/openapi.json`, (_request: Request, response: Response) => response.json(document))
  app.use(path, apiReference({ theme: 'elysiajs', url: `${path}/openapi.json`, pageTitle: 'Bookie API', hideModels: true }))
}

//#endregion
