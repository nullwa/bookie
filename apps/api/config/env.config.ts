import { z } from 'zod'

const SECONDS_PER_UNIT = { s: 1, m: 60, h: 3_600, d: 86_400 } as const

/** A duration written like `30s`, `15m`, `24h` or `30d`, read as a number of seconds. */
const duration = (fallback: `${number}${keyof typeof SECONDS_PER_UNIT}`) =>
  z
    .string()
    .regex(/^[1-9]\d*[smhd]$/, 'must be a duration like 15m, 24h or 30d')
    .transform((value) => Number(value.slice(0, -1)) * SECONDS_PER_UNIT[value.at(-1) as keyof typeof SECONDS_PER_UNIT])
    .prefault(fallback)

/**
 * Every environment variable the API reads, validated once at startup.
 * Values come from the root .env, which Bun loads through `--env-file` in package.json.
 * Add new variables here (and to the root .env.example), then read them with ConfigService.
 */
export const envSchema = z
  .object({
    /** Which environment the app runs in. Set by the scripts; .env gives the default for tests and tools. */
    APP_ENV: z.enum(['development', 'staging', 'production']).default('development'),
    API_PORT: z.coerce.number().int().positive().default(4000),
    API_CORS: z.url().default('http://localhost:3000'),
    /**
     * How many proxies (load balancer, nginx...) sit in front of the API. They pass the client's IP in
     * X-Forwarded-For; the API reads it from there, so rate limits count per client, not per proxy.
     * 0: the API is reached directly, and X-Forwarded-For is ignored (a client could fake it).
     */
    API_TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    /** PostgreSQL connection, e.g. postgres://user:password@localhost:5432/bookie. Required: no default. */
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: 'must be a postgres:// URL' }),
    /**
     * true: TypeORM updates the tables to match the entities at startup (no migrations). Convenient in
     * development, but a renamed or removed property drops its column and the data in it. Off by default,
     * and refused in production.
     */
    DATABASE_SYNC: z.stringbool().default(false),
    /** Signs the access tokens (HS256). At least 32 random characters, e.g. `openssl rand -base64 48`. Required. */
    AUTH_JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
    /** Signs the refresh tokens (HS256). Different from AUTH_JWT_SECRET, so neither token passes for the other. */
    AUTH_JWT_REFRESH_SECRET: z.string().min(32, 'must be at least 32 characters'),
    /** Lifetime of an access token, in seconds once read. Short: role changes wait for it. */
    AUTH_ACCESS_TTL: duration('15m'),
    /** Lifetime of a refresh token, in seconds once read: how long a user stays signed in. */
    AUTH_REFRESH_TTL: duration('30d'),
  })
  .refine((env) => !(env.APP_ENV === 'production' && env.DATABASE_SYNC), {
    path: ['DATABASE_SYNC'],
    error: 'must be false in production: syncing can drop columns and their data',
  })
  .refine((env) => env.AUTH_JWT_REFRESH_SECRET !== env.AUTH_JWT_SECRET, {
    path: ['AUTH_JWT_REFRESH_SECRET'],
    error: 'must differ from AUTH_JWT_SECRET',
  })

export type Env = z.infer<typeof envSchema>

/** Used by ConfigModule: throws a readable error listing every invalid or missing variable. */
export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config)
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}
