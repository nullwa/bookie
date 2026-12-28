import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Cron, CronExpression } from '@nestjs/schedule'

import type { Env } from '@/config/env.config'
import { UsersService } from '@/modules/users/users.service'

/**
 * Scheduled upkeep of the users' data, run by `ScheduleModule` (registered in `AppModule`).
 * Each task is safe to run on several instances at once: deleting what's expired twice changes nothing.
 * A failure is logged; the next run catches up.
 */
@Injectable()
export class UsersTasks {
  private readonly _logger = new Logger(UsersTasks.name)

  constructor(
    private readonly _usersService: UsersService,
    private readonly _configService: ConfigService<Env, true>
  ) {}

  /**
   * Deletes the expired sessions and refresh tokens, every hour, so their tables don't grow forever.
   */
  @Cron(CronExpression.EVERY_HOUR)
  async deleteExpiredSessions(): Promise<void> {
    try {
      const { sessions, tokens } = await this._usersService.deleteExpiredSessions()
      if (sessions || tokens) this._logger.log(`Deleted ${sessions} expired sessions and ${tokens} expired refresh tokens`)
    } catch (error) {
      this._logger.error("Couldn't delete the expired sessions", error instanceof Error ? error.stack : error)
    }
  }

  /**
   * Deletes the expired counts of sign-ins tried, every hour: anyone can add rows by typing addresses.
   */
  @Cron(CronExpression.EVERY_HOUR)
  async deleteExpiredLoginAttempts(): Promise<void> {
    try {
      await this._usersService.deleteExpiredLoginAttempts()
    } catch (error) {
      this._logger.error("Couldn't delete the expired sign-in attempts", error instanceof Error ? error.stack : error)
    }
  }

  /**
   * Deletes the accounts left unverified longer than `AUTH_UNVERIFIED_TTL`, every day at 3 AM.
   * Not those in use, with a booking or a session: clients needn't verify theirs.
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async deleteUnverifiedUsers(): Promise<void> {
    try {
      const deleted = await this._usersService.deleteUnverified(this._configService.get('AUTH_UNVERIFIED_TTL', { infer: true }))
      if (deleted) this._logger.log(`Deleted ${deleted} accounts never verified`)
    } catch (error) {
      this._logger.error("Couldn't delete the accounts never verified", error instanceof Error ? error.stack : error)
    }
  }
}
