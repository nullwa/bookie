import { Injectable, Logger } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'

import { UsersService } from '@/modules/users/users.service'

/**
 * Scheduled upkeep of the users' data, run by `ScheduleModule` (registered in `AppModule`).
 * Each task is safe to run on several instances at once: deleting what's expired twice changes nothing.
 */
@Injectable()
export class UsersTasks {
  private readonly _logger = new Logger(UsersTasks.name)

  constructor(private readonly _usersService: UsersService) {}

  /**
   * Deletes the expired refresh tokens, every hour, so `user_tokens` doesn't grow forever.
   * A failure is logged; the next run catches up.
   */
  @Cron(CronExpression.EVERY_HOUR)
  async deleteExpiredTokens(): Promise<void> {
    try {
      const deleted = await this._usersService.deleteExpiredTokens()
      if (deleted) this._logger.log(`Deleted ${deleted} expired refresh tokens`)
    } catch (error) {
      this._logger.error("Couldn't delete the expired refresh tokens", error instanceof Error ? error.stack : error)
    }
  }
}
