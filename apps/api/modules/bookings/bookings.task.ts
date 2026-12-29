import { Injectable, Logger } from '@nestjs/common'
import { Cron, CronExpression } from '@nestjs/schedule'

import { BookingsService } from '@/modules/bookings/bookings.service'

/**
 * Scheduled work on bookings, run by `ScheduleModule` (registered in `AppModule`): emails, and giving to someone
 * those nobody has taken.
 * Safe to run on several instances at once: each email is claimed before it's sent, and the calendar locked before a
 * booking is given.
 */
@Injectable()
export class BookingsTasks {
  private readonly _logger = new Logger(BookingsTasks.name)

  constructor(private readonly _bookingsService: BookingsService) {}

  /**
   * Gives the bookings about to start that nobody has taken to someone, every minute.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async assignUntaken(): Promise<void> {
    try {
      await this._bookingsService.assignUntaken()
    } catch (error) {
      this._logger.error("Couldn't assign the bookings nobody has taken", error instanceof Error ? error.stack : error)
    }
  }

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
