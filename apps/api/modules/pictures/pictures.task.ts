import { Injectable, Logger } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'

import { PicturesService } from '@/modules/pictures/pictures.service'

/**
 * Scheduled upkeep of the uploaded pictures, run by `ScheduleModule` (registered in `AppModule`).
 * Safe to run on several instances at once. A failure is logged; the next run catches up.
 */
@Injectable()
export class PicturesTasks {
  /**
   * Logs what each run deleted, and its failures.
   */
  private readonly _logger = new Logger(PicturesTasks.name)

  /**
   * Gets what the task needs from Nest.
   *
   * @param _picturesService Deletes the files.
   */
  constructor(private readonly _picturesService: PicturesService) {}

  /**
   * Deletes the pictures nothing shows anymore, every day at 4 AM, e.g. those of a deleted account.
   */
  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async deleteUnused(): Promise<void> {
    try {
      const deleted = await this._picturesService.deleteUnused()
      if (deleted) this._logger.log(`Deleted ${deleted} pictures nothing shows anymore`)
    } catch (error) {
      this._logger.error("Couldn't delete the unused pictures", error instanceof Error ? error.stack : error)
    }
  }
}
