import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { DataSource } from 'typeorm'

import { seedResponseSchema } from '@bookie/kit'
import type { SeedResponse } from '@bookie/kit'

import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { Public } from '@/common/decorators/public.decorator'
import { SEED_COUNTS, SEED_EMAIL_DOMAIN, SEED_PASSWORD, seedUsers } from '@/database/seeds/users.seed'

/**
 * Development tools, under `/dev`, all public.
 * `DevModule` isn't loaded in production, so none of these routes exist there.
 */
@ApiTags('Development')
@Public()
@Controller('dev')
export class DevController {
  constructor(private readonly _dataSource: DataSource) {}

  /**
   * `POST /dev/seed`: replaces the fake accounts with fresh ones (see {@link seedUsers}).
   *
   * @returns How many accounts were created, their password, and one account of each role.
   */
  @ApiDoc({
    summary: 'Seed the database',
    description: `Replaces the fake accounts (\`@${SEED_EMAIL_DOMAIN}\`) with fresh ones of every role, gives each owner a business with managers, staff and services, and keeps every other account. They all have the password \`${SEED_PASSWORD}\`; sign in as \`client@${SEED_EMAIL_DOMAIN}\`, \`owner@${SEED_EMAIL_DOMAIN}\`... Same as \`bun run db:seed\`. Development and staging only.`,
    response: seedResponseSchema,
  })
  @HttpCode(HttpStatus.OK)
  @Post('seed')
  async seed(): Promise<SeedResponse> {
    const users = await seedUsers(this._dataSource)
    return { users, password: SEED_PASSWORD, accounts: Object.keys(SEED_COUNTS).map((role) => `${role}@${SEED_EMAIL_DOMAIN}`) }
  }
}
