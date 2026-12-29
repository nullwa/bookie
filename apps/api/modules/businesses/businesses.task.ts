import { Injectable, Logger } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'

import { BusinessesService } from '@/modules/businesses/businesses.service'

/**
 * Scheduled work on businesses, run by `ScheduleModule` (registered in `AppModule`): deleting those left paused.
 * Safe to run on several instances at once: each email is claimed before it's sent, and a business locked before it's
 * deleted.
 */
@Injectable()
export class BusinessesTasks {
  /**
   * Logs what was deleted, and the failures.
   */
  private readonly _logger = new Logger(BusinessesTasks.name)

  /**
   * Gets what the tasks need from Nest.
   *
   * @param _businessesService Finds and deletes the businesses.
   */
  constructor(private readonly _businessesService: BusinessesService) {}

  /**
   * Emails the owners whose paused business will soon be deleted: checks every hour which are due.
   */
  @Cron(CronExpression.EVERY_HOUR)
  async warnOwners(): Promise<void> {
    try {
      await this._businessesService.warnOwners()
    } catch (error) {
      this._logger.error("Couldn't warn the owners of paused businesses", error instanceof Error ? error.stack : error)
    }
  }

  /**
   * Deletes the businesses left paused, every hour.
   */
  @Cron(CronExpression.EVERY_HOUR)
  async deletePaused(): Promise<void> {
    try {
      const deleted = await this._businessesService.deletePaused()
      if (deleted) this._logger.log(`Deleted ${deleted} businesses left paused`)
    } catch (error) {
      this._logger.error("Couldn't delete the businesses left paused", error instanceof Error ? error.stack : error)
    }
  }
}
