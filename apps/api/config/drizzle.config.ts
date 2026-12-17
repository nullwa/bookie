import { defineConfig } from 'drizzle-kit'

import { envSchema } from './env.config'

/**
 * drizzle-kit (migrations, studio). Run through the `db:*` scripts in package.json, which pass `--config`
 * and load the root .env so DATABASE_URL is set.
 * Paths below are relative to apps/api (where the scripts run), not to this file.
 * Relative import above: drizzle-kit loads this file itself and doesn't resolve the `@/` alias.
 */
const url = envSchema.shape.DATABASE_URL.safeParse(process.env.DATABASE_URL)
if (!url.success) {
  throw new Error(`DATABASE_URL in the root .env is missing or invalid: ${url.error.issues[0]?.message}`)
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './database/schema.ts',
  out: './database/migrations',
  dbCredentials: { url: url.data },
  // Must match the runtime client in database.module.ts.
  casing: 'snake_case',
  strict: true,
  verbose: true,
})
