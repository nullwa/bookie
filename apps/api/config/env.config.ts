import { z } from 'zod'

/**
 * Every environment variable the API reads, validated once at startup.
 * Values come from the root .env, which Bun loads through `--env-file` in package.json.
 * Add new variables here, then read them with ConfigService.
 */
export const envSchema = z.object({
  /** Which environment the app runs in. Set by the scripts; .env gives the default for tests and tools. */
  APP_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  API_CORS: z.url().default('http://localhost:3000'),
  /** PostgreSQL connection, e.g. postgres://user:password@localhost:5432/bookie. Required: no default. */
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: 'must be a postgres:// URL' }),
  /**
   * true: TypeORM updates the tables to match the entities at startup (no migrations). Convenient in
   * development, but a renamed or removed property drops its column and the data in it. Off by default.
   */
  DATABASE_SYNC: z.stringbool().default(false),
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
