import { Injectable, Logger } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'

import { BookingsService } from '@/modules/bookings/bookings.service'

/**
 * Scheduled emails about bookings, run by `ScheduleModule` (registered in `AppModule`).
 * Safe to run on several instances at once: each email is claimed before it's sent.
 */
@Injectable()
export class BookingsTasks {
  private readonly _logger = new Logger(BookingsTasks.name)

  constructor(private readonly _bookingsService: BookingsService) {}

  /**
   * Tells customers their booking is confirmed, every minute: nothing else happens when one confirms itself.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async sendConfirmations(): Promise<void> {
    try {
      await this._bookingsService.sendConfirmations()
    } catch (error) {
      this._logger.error("Couldn't send the booking confirmations", error instanceof Error ? error.stack : error)
    }
  }
}
