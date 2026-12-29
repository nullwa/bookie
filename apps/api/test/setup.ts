/**
 * Preloaded before every test run (`--preload` in package.json): tests never touch the dev database.
 * - Points DATABASE_URL at `<dev database>_test` (e.g. bookie → bookie_test).
 * - Creates that database if it doesn't exist.
 * - Rebuilds its tables from the entities on every run, so the schema always matches the code.
 * - Empties `MAIL_HOST`, so tests never send real emails: they're written to the (silenced) log.
 * - Points `API_UPLOADS_DIR` at a temporary folder, deleted at the end: a test never touches the pictures of development.
 * - Sets a fake Google client, so Google sign-in is on whatever `.env` says (Google itself is faked).
 */
import 'reflect-metadata'

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { Client } from 'pg'
import { DataSource } from 'typeorm'

import { databaseConfig } from '@/config/database.config'
import { validateEnv } from '@/config/env.config'

// Same validation as the app: a missing or invalid variable fails here with a readable message.
const env = validateEnv(process.env)

const devUrl = new URL(env.DATABASE_URL)
const devName = devUrl.pathname.slice(1)
const testName = devName.endsWith('_test') ? devName : `${devName}_test`

const testUrl = new URL(devUrl)
testUrl.pathname = `/${testName}`

// CREATE DATABASE can't run inside the target database: connect to the default `postgres` one.
const serverUrl = new URL(devUrl)
serverUrl.pathname = '/postgres'
const server = new Client({ connectionString: serverUrl.toString() })
await server.connect()
const { rowCount } = await server.query('SELECT 1 FROM pg_database WHERE datname = $1', [testName])
if (!rowCount) await server.query(`CREATE DATABASE "${testName}"`)
await server.end()

// Rebuilt from scratch on every run (dropSchema), whatever DATABASE_SYNC says: the test data is disposable, and
// a schema change (e.g. a new required column) never trips on rows left by an earlier run.
const dataSource = await new DataSource({
  ...databaseConfig({ DATABASE_URL: testUrl.toString(), DATABASE_SYNC: true }),
  dropSchema: true,
}).initialize()
await dataSource.destroy()

// The writes: the app built by each test (ConfigModule) then reads the test database's URL, and no SMTP server.
process.env.DATABASE_URL = testUrl.toString()
process.env.MAIL_HOST = ''

/**
 * The temporary folder of the pictures the tests upload, deleted when they end.
 */
const uploads = mkdtempSync(join(tmpdir(), 'bookie-uploads-'))
process.env.API_UPLOADS_DIR = uploads
process.on('exit', () => rmSync(uploads, { recursive: true, force: true }))
process.env.GOOGLE_CLIENT = 'test-client.apps.googleusercontent.com'
process.env.GOOGLE_SECRET = 'test-secret'
