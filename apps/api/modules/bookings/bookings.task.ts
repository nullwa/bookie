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
   * Tells customers their booking is confirmed, every minute.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async sendConfirmations(): Promise<void> {
    try {
      await this._bookingsService.sendConfirmations()
    } catch (error) {
      this._logger.error("Couldn't send the booking confirmations", error instanceof Error ? error.stack : error)
    }
  }

  /**
   * Reminds customers of their booking the day before: checks every minute which are due.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async remindCustomers(): Promise<void> {
    try {
      await this._bookingsService.remindCustomers()
    } catch (error) {
      this._logger.error("Couldn't remind the customers of their bookings", error instanceof Error ? error.stack : error)
    }
  }

  /**
   * Tells customers their booking starts soon and isn't confirmed, every minute.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async warnUnconfirmed(): Promise<void> {
    try {
      await this._bookingsService.warnUnconfirmed()
    } catch (error) {
      this._logger.error("Couldn't warn the customers of unconfirmed bookings", error instanceof Error ? error.stack : error)
    }
  }

  /**
   * Reminds businesses of the bookings they haven't confirmed: checks every minute which are due.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async remindBusinesses(): Promise<void> {
    try {
      await this._bookingsService.remindBusinesses()
    } catch (error) {
      this._logger.error("Couldn't remind the businesses of their bookings to confirm", error instanceof Error ? error.stack : error)
    }
  }
}
