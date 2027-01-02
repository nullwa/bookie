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
     * The port a host such as Vercel gives the API. It wins over `API_PORT`.
     * Set by the host: leave it out of `.env`.
     */
    PORT: z.coerce.number().int().positive().optional(),
    /**
     * The web app's origin, the only one allowed to call the API from a browser.
     */
    API_CORS: z.url().default('http://localhost:3000'),
    /**
     * The address the API is reached at from outside.
     * Links in emails point to it (e.g. `<API_URL>/auth/verify-email?token=…`). `http://localhost:<API_PORT>`
     * unless set; a trailing slash is dropped.
     * With a path, every route moves under it: with `https://bookie.tn/api`, `/auth/login` is at `/api/auth/login`.
     */
    API_URL: z
      .url()
      .transform((url) => url.replace(/\/+$/, ''))
      .optional(),
    /**
     * How many proxies (load balancer, nginx...) sit in front of the API.
     * They pass the client's IP in `X-Forwarded-For`; the API reads it from there, so rate limits count
     * per client, not per proxy. `0`: the API is reached directly, and `X-Forwarded-For` is ignored (a
     * client could fake it).
     */
    API_TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    /**
     * The folder of the uploaded pictures, served at `<API_URL>/uploads`.
     * Relative to `apps/api`, or absolute. Back it up with the database; keep it out of the code's folder in production, so
     * a deployment doesn't empty it.
     */
    API_UPLOADS_DIR: z.string().min(1).default('uploads'),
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
     * The account and the session are still checked on every request, so a sign-out or a deactivation
     * doesn't wait for it.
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
     * The least time between two emails of the same kind (verification, password reset) to the same
     * address, in seconds once read.
     * Requests in between are answered as usual but send nothing, so nobody can flood an inbox.
     */
    AUTH_EMAIL_COOLDOWN: duration('1m'),
    /**
     * How long an account may stay with its email address unverified before it's deleted, in seconds
     * once read.
     * Checked every day at 3 AM (`UsersTasks`); the address is then free to register again.
     */
    AUTH_UNVERIFIED_TTL: duration('7d'),
    /**
     * The OAuth client id in Google Cloud, e.g. `1234-abc.apps.googleusercontent.com`.
     * Its authorized redirect URIs must include `<API_URL>/auth/google/callback`. Empty turns Google
     * sign-in off: `GET /auth/google` then answers `NOT_FOUND`.
     */
    GOOGLE_CLIENT: z.string().trim().default(''),
    /**
     * The OAuth client secret that goes with `GOOGLE_CLIENT`.
     * The API uses it to swap the code from Google's callback for the user's profile. Required when
     * `GOOGLE_CLIENT` is set.
     */
    GOOGLE_SECRET: z.string().trim().default(''),
    /**
     * The SMTP server that sends the emails, e.g. `sandbox.smtp.mailtrap.io`.
     * Empty outside production: the emails are then written to the log instead of sent. Required in
     * production.
     */
    MAIL_HOST: z.string().default(''),
    /**
     * The SMTP server's port, e.g. `587` or `2525`.
     * Port `465` is encrypted from the start; any other is upgraded with STARTTLS.
     */
    MAIL_PORT: z.coerce.number().int().positive().default(587),
    /**
     * The SMTP account's user name; empty for a server without authentication.
     */
    MAIL_USER: z.string().default(''),
    /**
     * The SMTP account's password.
     */
    MAIL_PASS: z.string().default(''),
    /**
     * The sender's name, as mail clients show it, e.g. `Bookie App`.
     */
    MAIL_FROM_NAME: z.string().min(1).default('Bookie'),
    /**
     * The sender's address, e.g. `no-reply@bookie.tn`.
     */
    MAIL_FROM_EMAIL: z.email().default('no-reply@bookie.test'),
    /**
     * The web app's address.
     * Emails and the pages they open link back to it. A trailing slash is dropped.
     */
    MAIL_FRONTEND_URL: z
      .url()
      .transform((url) => url.replace(/\/+$/, ''))
      .default('http://localhost:3000'),
    /**
     * Where users can write for help, shown at the bottom of every email; empty to show nothing.
     */
    MAIL_SUPPORT_EMAIL: z.union([z.email(), z.literal('')]).default(''),
    /**
     * How long a password reset link works, in seconds once read (e.g. `1h`).
     * Short: whoever reads the email can change the password.
     */
    MAIL_RESET_PASSWORD_VALIDITY: duration('1h'),
  })
  .refine((env) => !(env.APP_ENV === 'production' && env.DATABASE_SYNC), {
    path: ['DATABASE_SYNC'],
    error: 'must be false in production: syncing can drop columns and their data',
  })
  .refine((env) => !(env.APP_ENV === 'production' && !env.MAIL_HOST), {
    path: ['MAIL_HOST'],
    error: 'is required in production: without it, emails are only written to the log',
  })
  .refine((env) => !env.GOOGLE_CLIENT || env.GOOGLE_SECRET, {
    path: ['GOOGLE_SECRET'],
    error: 'is required when GOOGLE_CLIENT is set',
  })
  .refine((env) => env.AUTH_JWT_REFRESH_SECRET !== env.AUTH_JWT_SECRET, {
    path: ['AUTH_JWT_REFRESH_SECRET'],
    error: 'must differ from AUTH_JWT_SECRET',
  })
  .transform(({ PORT, ...env }) => {
    const port = PORT ?? env.API_PORT
    const url = env.API_URL ?? `http://localhost:${port}`
    // `API_PATH` isn't a variable: it's the path of `API_URL` that every route starts with, such as `/api`, or nothing.
    return { ...env, API_PORT: port, API_URL: url, API_PATH: new URL(url).pathname.replace(/\/+$/, '') }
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
