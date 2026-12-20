import { z } from 'zod'

/**
 * How many seconds each unit of a {@link duration} stands for.
 */
const SECONDS_PER_UNIT = { s: 1, m: 60, h: 3_600, d: 86_400 } as const

/**
 * A duration written like `30s`, `15m`, `24h` or `30d`, read as a number of seconds.
 *
 * @param fallback The duration when the variable isn't set.
 * @returns A Zod schema that gives the number of seconds.
 */
const duration = (fallback: `${number}${keyof typeof SECONDS_PER_UNIT}`) =>
  z
    .string()
    .regex(/^[1-9]\d*[smhd]$/, 'must be a duration like 15m, 24h or 30d')
    .transform((value) => Number(value.slice(0, -1)) * SECONDS_PER_UNIT[value.at(-1) as keyof typeof SECONDS_PER_UNIT])
    .prefault(fallback)

/**
 * Every environment variable the API reads, validated once at startup.
 * Values come from the root `.env`, which Bun loads through `--env-file` in `package.json`. Add new
 * variables here (and to the root `.env.example`), then read them with `ConfigService`.
 */
export const envSchema = z
  .object({
    /**
     * Which environment the app runs in.
     * Set by the scripts; `.env` gives the default for tests and tools.
     */
    APP_ENV: z.enum(['development', 'staging', 'production']).default('development'),
    /**
     * Port the API listens on.
     */
    API_PORT: z.coerce.number().int().positive().default(4000),
    /**
     * The web app's origin, the only one allowed to call the API from a browser.
     */
    API_CORS: z.url().default('http://localhost:3000'),
    /**
     * The address the API is reached at from outside, without a trailing slash.
     * Links in emails point to it (e.g. `<API_URL>/auth/verify-email?token=…`).
     */
    API_URL: z.url().default('http://localhost:4000'),
    /**
     * How many proxies (load balancer, nginx...) sit in front of the API.
     * They pass the client's IP in `X-Forwarded-For`; the API reads it from there, so rate limits count
     * per client, not per proxy. `0`: the API is reached directly, and `X-Forwarded-For` is ignored (a
     * client could fake it).
     */
    API_TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    /**
     * PostgreSQL connection, e.g. `postgres://user:password@localhost:5432/bookie`.
     * Required: no default.
     */
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: 'must be a postgres:// URL' }),
    /**
     * Whether TypeORM updates the tables to match the entities at startup (no migrations).
     * Convenient in development, but a renamed or removed property drops its column and the data in it.
     * Off by default, and refused in production.
     */
    DATABASE_SYNC: z.stringbool().default(false),
    /**
     * Signs the access tokens (HS256).
     * At least 32 random characters, e.g. `openssl rand -base64 48`. Required.
     */
    AUTH_JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
    /**
     * Signs the refresh tokens (HS256).
     * Different from `AUTH_JWT_SECRET`, so neither token passes for the other. Required.
     */
    AUTH_JWT_REFRESH_SECRET: z.string().min(32, 'must be at least 32 characters'),
    /**
     * Lifetime of an access token, in seconds once read.
     * Short: role changes wait for it.
     */
    AUTH_ACCESS_TTL: duration('15m'),
    /**
     * Lifetime of a refresh token, in seconds once read.
     * How long a user stays signed in without using the app.
     */
    AUTH_REFRESH_TTL: duration('30d'),
    /**
     * Lifetime of an email verification link, in seconds once read.
     * After it, the user asks for a new one.
     */
    AUTH_EMAIL_VERIFICATION_TTL: duration('24h'),
    /**
     * The SMTP server that sends the emails, e.g. `smtp-relay.brevo.com`.
     * Empty outside production: the emails are then written to the log instead of sent. Required in
     * production.
     */
    SMTP_HOST: z.string().default(''),
    /**
     * The SMTP server's port: `587` (STARTTLS) unless set, `465` with `SMTP_SECURE=true`.
     */
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    /**
     * Whether the connection is encrypted from the start (port 465).
     * `false` upgrades it with STARTTLS instead (port 587).
     */
    SMTP_SECURE: z.stringbool().default(false),
    /**
     * The SMTP account's user name; empty for a server without authentication.
     */
    SMTP_USER: z.string().default(''),
    /**
     * The SMTP account's password.
     */
    SMTP_PASSWORD: z.string().default(''),
    /**
     * Who the emails come from, e.g. `Bookie <no-reply@bookie.tn>`.
     */
    MAIL_FROM: z.string().min(1).default('Bookie <no-reply@bookie.test>'),
  })
  .refine((env) => !(env.APP_ENV === 'production' && env.DATABASE_SYNC), {
    path: ['DATABASE_SYNC'],
    error: 'must be false in production: syncing can drop columns and their data',
  })
  .refine((env) => !(env.APP_ENV === 'production' && !env.SMTP_HOST), {
    path: ['SMTP_HOST'],
    error: 'is required in production: without it, emails are only written to the log',
  })
  .refine((env) => env.AUTH_JWT_REFRESH_SECRET !== env.AUTH_JWT_SECRET, {
    path: ['AUTH_JWT_REFRESH_SECRET'],
    error: 'must differ from AUTH_JWT_SECRET',
  })

/**
 * The validated environment, as `ConfigService<Env, true>` gives it.
 */
export type Env = z.infer<typeof envSchema>

/**
 * Validates the environment, for `ConfigModule`, the seed script and the test setup.
 *
 * @param config The raw variables, e.g. `process.env`.
 * @returns The variables parsed, with defaults applied.
 * @throws Error listing every invalid or missing variable, in a readable form.
 */
export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config)
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}
