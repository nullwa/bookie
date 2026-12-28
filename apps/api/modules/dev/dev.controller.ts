import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { ApiTags } from '@nestjs/swagger'
import { DataSource } from 'typeorm'

import { seedResponseSchema } from '@bookie/kit'
import type { SeedResponse } from '@bookie/kit'

import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { Public } from '@/common/decorators/public.decorator'
import type { Env } from '@/config/env.config'
import { seedDatabase } from '@/database/seeds/database.seed'
import { SEED_EMAIL_DOMAIN, SEED_ENTERPRISE_EMAIL, SEED_PASSWORD } from '@/database/seeds/users.seed'

/**
 * Development tools, under `/dev`, all public.
 * `DevModule` isn't loaded in production, so none of these routes exist there.
 */
@ApiTags('Development')
@Public()
@Controller('dev')
export class DevController {
  constructor(
    private readonly _dataSource: DataSource,
    private readonly _configService: ConfigService<Env, true>
  ) {}

  //#region Database

  /**
   * `POST /dev/seed`: updates the tables, and replaces the fake data with fresh data (see {@link seedDatabase}).
   * The tables are only updated with `DATABASE_SYNC=true`.
   *
   * @returns What was created, the password of the accounts, and the ones to sign in with.
   */
  @ApiDoc({
    summary: 'Update and refill the database',
    description: `Updates the tables to match the code (with \`DATABASE_SYNC=true\`), then replaces the fake data with fresh data: accounts of every role, and businesses with managers, staff, services, opening hours, blocked times and bookings. Accounts you created yourself are kept, unless a fake business created them. The fake ones all have the password \`${SEED_PASSWORD}\`; sign in as \`client@${SEED_EMAIL_DOMAIN}\`, \`owner@${SEED_EMAIL_DOMAIN}\`..., or as \`${SEED_ENTERPRISE_EMAIL}\`, an owner with several businesses. Same as \`bun run db:seed\`. Development and staging only.`,
    response: seedResponseSchema,
  })
  @HttpCode(HttpStatus.OK)
  @Post('seed')
  seed(): Promise<SeedResponse> {
    return seedDatabase(this._dataSource, this._configService.get('DATABASE_SYNC', { infer: true }))
  }

  //#endregion
}
