import { Injectable, Logger } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'

import { AuthService } from '@/modules/auth/auth.service'

/**
 * Scheduled emails about accounts, run by `ScheduleModule` (registered in `AppModule`).
 * Safe to run on several instances at once: each email is claimed before it's sent.
 */
@Injectable()
export class AuthTasks {
  private readonly _logger = new Logger(AuthTasks.name)

  constructor(private readonly _authService: AuthService) {}

  /**
   * Reminds the clients who haven't verified their address, every day at 9 AM.
   */
  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async remindUnverifiedClients(): Promise<void> {
    try {
      await this._authService.remindUnverified()
    } catch (error) {
      this._logger.error("Couldn't remind the clients to verify their address", error instanceof Error ? error.stack : error)
    }
  }
}
