/**
 * Creates an administrator in the database of `DATABASE_URL`:
 * `bun run db:admin <email> <first name> <last name>`.
 * Works in every environment, production included. The password is asked for, never taken as an
 * argument, which would leave it in the shell's history; a script can pipe it in instead.
 */
import 'reflect-metadata'

import { Logger } from '@nestjs/common'
import { DataSource } from 'typeorm'
import { z } from 'zod'

import { createUserSchema } from '@bookie/kit'

import { databaseConfig } from '@/config/database.config'
import { validateEnv } from '@/config/env.config'
import { createAdmin } from '@/database/seeds/admin.seed'

/**
 * Logs the result, or the failure.
 */
const logger = new Logger('CreateAdmin')

/**
 * Reads the arguments and the password, creates the admin, then closes the connection.
 * Never syncs the tables, whatever `DATABASE_SYNC` says: they must already exist.
 *
 * @throws Error for missing or invalid arguments, two passwords that differ, or an email already used.
 */
async function main() {
  const [email, firstName, lastName, ...rest] = process.argv.slice(2)
  if (!email || !firstName || !lastName || rest.length) throw new Error('Usage: bun run db:admin <email> <first name> <last name> (quote a name with spaces)')

  const env = validateEnv(process.env)
  const password = await readPassword()
  const result = createUserSchema.safeParse({ email, firstName, lastName, password, role: 'admin' })
  if (!result.success) throw new Error(`Invalid account:\n${z.prettifyError(result.error)}`)

  const dataSource = await new DataSource({ ...databaseConfig(env), synchronize: false }).initialize()
  try {
    const admin = await createAdmin(dataSource, result.data)
    logger.log(`Created the admin ${admin.email} (id ${admin.id}, ${env.APP_ENV})`)
  } finally {
    await dataSource.destroy()
  }
}

main().catch((error) => {
  logger.error(error instanceof Error ? error.message : error)
  process.exit(1)
})

/** #region Helpers */

/**
 * Reads the new password: asked for twice in a terminal, else the first line piped in.
 *
 * @returns The password in clear.
 * @throws Error if the two passwords differ.
 */
async function readPassword(): Promise<string> {
  const { stdin } = process
  if (!stdin.isTTY) {
    // Not Bun.stdin.text(): awaited inside a function, it lets the process exit before the text comes.
    let piped = ''
    stdin.setEncoding('utf8')
    for await (const chunk of stdin) piped += chunk
    return piped.split(/\r?\n/)[0]!
  }

  const password = await askHidden('Password: ')
  if ((await askHidden('Again: ')) !== password) throw new Error('The two passwords differ.')
  return password
}

/**
 * Asks for a line in the terminal without showing what is typed.
 * Ctrl+C stops the script.
 *
 * @param question What to ask.
 * @returns The line typed.
 */
function askHidden(question: string): Promise<string> {
  const { stdin, stdout } = process
  stdout.write(question)
  stdin.setRawMode(true)
  stdin.setEncoding('utf8')
  stdin.resume()

  return new Promise((resolve) => {
    let line = ''
    const finish = () => {
      stdin.off('data', onData)
      stdin.setRawMode(false)
      stdin.pause()
      stdout.write('\n')
    }
    const onData = (chunk: string) => {
      // A paste comes as one chunk: read it character by character.
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          finish()
          return resolve(line)
        }
        if (char === '\u0003') {
          finish()
          process.exit(130)
        }
        if (char === '\u007f' || char === '\b') line = Array.from(line).slice(0, -1).join('')
        else if (char >= ' ') line += char
      }
    }
    stdin.on('data', onData)
  })
}

/** #endregion */
