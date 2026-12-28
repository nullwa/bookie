import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { AvailabilityModule } from '@/modules/availability/availability.module'
import { BookingsController } from '@/modules/bookings/bookings.controller'
import { BookingsService } from '@/modules/bookings/bookings.service'
import { BookingsTasks } from '@/modules/bookings/bookings.task'
import { BookingEntity } from '@/modules/bookings/entities/booking.entity'
import { MailModule } from '@/modules/mail/mail.module'
import { StaffModule } from '@/modules/staff/staff.module'
import { UsersModule } from '@/modules/users/users.module'

/**
 * What customers book: a service, at a time, with someone.
 * Registers the `bookings` repository, and the routes of {@link BookingsController}. {@link BookingsTasks} emails
 * customers once their booking is confirmed.
 */
@Module({
  imports: [TypeOrmModule.forFeature([BookingEntity]), AvailabilityModule, MailModule, StaffModule, UsersModule],
  controllers: [BookingsController],
  providers: [BookingsService, BookingsTasks],
})
export class BookingsModule {}
