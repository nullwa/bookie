import { z } from 'zod'

/**
 * Every environment variable the API reads, validated once at startup.
 * Values come from the root .env, which Bun loads through `--env-file` in package.json.
 * Add new variables here, then read them with ConfigService.
 */
export const envSchema = z.object({
  /** How the code runs. Set by the scripts (and by `bun test`), not by .env. */
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  /** Where the code runs. Staging runs production code (NODE_ENV=production) with APP_ENV=staging. */
  APP_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  API_CORS: z.url().default('http://localhost:3000'),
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
