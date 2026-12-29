import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common'
import { ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger'

import { CancelBookingDto, CreateBookingDto, IdParamsDto, ListBookingsDto, SetAttendanceDto, UpdateBookingDto, bookingPageSchema, bookingSchema } from '@bookie/kit'
import type { AuthUser, Booking, BookingPage } from '@bookie/kit'

import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { BookingsService } from '@/modules/bookings/bookings.service'

/**
 * Routes under `/bookings`, for customers and the people of the businesses.
 * Anyone signed in books for themselves and handles their own bookings; the owner, managers and staff of
 * a business handle all of its bookings. A booking that is neither answers `NOT_FOUND`, as if it didn't
 * exist. The work is done by {@link BookingsService}.
 */
@ApiTags('Bookings')
@Controller('bookings')
export class BookingsController {
  constructor(private readonly _bookingsService: BookingsService) {}

  //#region Bookings

  /**
   * `POST /bookings`: books a service.
   *
   * @param me The signed-in user.
   * @param dto The service, the time, and maybe who performs it and the customer it is for.
   * @returns The booking.
   * @throws ApiException `NOT_FOUND` (404) if the user can't see such a service, or the person doesn't
   * perform it.
   * @throws ApiException `FORBIDDEN` (403) for a customer of a business the user isn't part of.
   * @throws ApiException `CUSTOMER_BLOCKED` (403) if the business blocked the user.
   * @throws ApiException `PHONE_REQUIRED` (409) if the user has no phone number and isn't part of the business.
   * @throws ApiException `BOOKING_LIMIT_REACHED` (409) if a client has as many bookings to come there as they can.
   * @throws ApiException `SLOT_TAKEN` (409) if nobody can perform it then.
   */
  @ApiDoc({
    summary: 'Book a service',
    description:
      "Books a service at one of the times GET /availability gives; any other time gets SLOT_TAKEN. Each business sets how far ahead a client books (maxDaysAhead) and how many bookings to come they can have there (maxUpcoming, BOOKING_LIMIT_REACHED). One the business blocked can't book there (CUSTOMER_BLOCKED). note is anything the business should know. The people of the business have no such limits, and can start at any time from now on, even closed or between two quarters, e.g. for a walk-in, as long as someone is free and nothing is blocked: isOutsideHours then says if it's closed. staffId is who performs it: without it, staff is null until someone of the business takes the booking or is given it (PATCH /bookings/:id with staffId); the time stays kept for it. If only one person performs the service, it's theirs at once. A service that takes a resource (a table, a room...) keeps the smallest one free for guests, how many people come (1 unless given); if it only takes that, staffId is refused, and if someone performs it too, both must be free. Without customer, the booking is for the signed-in user, who needs a phone number (PHONE_REQUIRED). Clients give it at registration; an owner, or a client who signed up with Google, adds it with PATCH /users/me. It stays pending, with its time kept, until someone of the business confirms it (POST /bookings/:id/confirm) or cancels it, unless the business confirms automatically (autoConfirm). The people of the business book for a customer with customer, and their bookings are confirmed at once: the phone number finds the customer, or creates a placeholder with this name. phone can be left out for a walk-in who doesn't give one. Whoever then signs up with this number, or adds it to their profile, gets all of its bookings. A customer with an account is emailed when their booking is received and once it's confirmed, when the business moves or cancels it, the day before as a reminder, and 2 hours before the start if it still isn't confirmed, to check with the business. The owner is reminded by email of all the bookings to confirm, once a day, every 3 hours for those that start within a day, and 2 hours before.",
    status: HttpStatus.CREATED,
    response: bookingSchema,
    errors: ['FORBIDDEN', 'CUSTOMER_BLOCKED', 'NOT_FOUND', 'PHONE_REQUIRED', 'BOOKING_LIMIT_REACHED', 'SLOT_TAKEN'],
  })
  @Post()
  create(@CurrentUser() me: AuthUser, @Body() dto: CreateBookingDto): Promise<Booking> {
    return this._bookingsService.create(me, dto)
  }

  /**
   * `GET /bookings`: the user's own bookings, or a business's.
   *
   * @param query The id of the business, if any, which bookings, and the page.
   * @param me The signed-in user.
   * @returns That page of the bookings, by date.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business.
   */
  @ApiDoc({
    summary: 'List the bookings',
    description: "The signed-in user's own bookings, in every business. With businessId, all the bookings of that business, for the people who work there, or those of one of its customers with customerId. By date, 100 per page, the earliest first unless order is desc; past and cancelled ones included, unless status says otherwise. from and to keep those that start between two dates, both included, in the time zone of their business: a week of the calendar, or from today for those to come. total counts those of every page.",
    response: bookingPageSchema,
    errors: ['VALIDATION_FAILED', 'NOT_FOUND'],
  })
  @ApiQuery({ name: 'businessId', type: 'integer', required: false, description: "The business's id, for its bookings instead of your own." })
  @ApiQuery({ name: 'customerId', type: 'integer', required: false, description: 'Only those of this customer. Needs businessId.' })
  @ApiQuery({ name: 'status', type: 'string', required: false, description: 'One or more of pending, confirmed, completed, no_show and cancelled, separated by commas.' })
  @ApiQuery({ name: 'from', type: 'string', format: 'date', required: false, description: 'The first day, as YYYY-MM-DD.' })
  @ApiQuery({ name: 'to', type: 'string', format: 'date', required: false, description: 'The last day, as YYYY-MM-DD.' })
  @ApiQuery({ name: 'order', enum: ['asc', 'desc'], required: false, description: 'asc for the earliest first, desc for the latest first.' })
  @ApiQuery({ name: 'page', type: 'integer', required: false, description: 'The page, from 1.' })
  @Get()
  list(@Query() query: ListBookingsDto, @CurrentUser() me: AuthUser): Promise<BookingPage> {
    return this._bookingsService.list(me, query)
  }

  /**
   * `PATCH /bookings/:id`: moves a booking, takes it, or gives it to someone.
   *
   * @param params The id of the booking.
   * @param me The signed-in user.
   * @param dto The new time, person, number of guests or resource.
   * @returns The booking as it is now.
   * @throws ApiException `NOT_FOUND` (404) if there is no such booking for the user, or the person
   * doesn't perform the service.
   * @throws ApiException `CUSTOMER_BLOCKED` (403) for a customer the business blocked.
   * @throws ApiException `CONFLICT` (409) if it is cancelled or has started, or for its customer, starts in less than
   * its notice.
   * @throws ApiException `SLOT_TAKEN` (409) if the person isn't free then.
   */
  @ApiDoc({
    summary: 'Move a booking',
    description: 'Moves a booking to another time (startsAt), another person (staffId), or both, by its customer or the business. The new time follows the rules of a new booking. With staffId, someone of the business also takes a booking that has nobody (staff null), or gives it to a colleague. For a resource, guests changes how many people come, and the business can choose the resource with resourceId; otherwise another time or number of guests keeps the smallest free one again. Once it starts in less than changeNotice hours, only the business can change it (CONFLICT for its customer). Moved by the customer, it is pending again, until the business confirms it, unless it does automatically; by the business, it is confirmed. A cancelled booking, or one that has started, can\'t be moved (CONFLICT).',
    response: bookingSchema,
    errors: ['FORBIDDEN', 'CUSTOMER_BLOCKED', 'NOT_FOUND', 'CONFLICT', 'SLOT_TAKEN'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The booking's id." })
  @Patch(':id')
  update(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser, @Body() dto: UpdateBookingDto): Promise<Booking> {
    return this._bookingsService.update(me, id, dto)
  }

  /**
   * `POST /bookings/:id/confirm`: confirms a booking a client made.
   *
   * @param params The id of the booking.
   * @param me The signed-in user.
   * @returns The booking, confirmed.
   * @throws ApiException `FORBIDDEN` (403) for its customer.
   * @throws ApiException `NOT_FOUND` (404) if there is no such booking for the user.
   * @throws ApiException `CONFLICT` (409) if it is cancelled or has started.
   */
  @ApiDoc({
    summary: 'Confirm a booking',
    description: 'Confirms a pending booking, for the people of the business: the owner, managers and staff. Nothing else confirms it, but changing it with PATCH. To refuse it, cancel it. Confirming twice is fine.',
    response: bookingSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The booking's id." })
  @HttpCode(HttpStatus.OK)
  @Post(':id/confirm')
  confirm(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser): Promise<Booking> {
    return this._bookingsService.confirm(me, id)
  }

  /**
   * `POST /bookings/:id/cancel`: cancels a booking.
   *
   * @param params The id of the booking.
   * @param me The signed-in user.
   * @param dto Why, if they say.
   * @returns The booking, cancelled.
   * @throws ApiException `NOT_FOUND` (404) if there is no such booking for the user.
   * @throws ApiException `CONFLICT` (409) if it is already cancelled or over, or for its customer, has started, or
   * starts in less than its notice and was booked more than 10 minutes ago.
   */
  @ApiDoc({
    summary: 'Cancel a booking',
    description: "Cancels a booking, pending or confirmed, by its customer or the business: its time is free again. It stays in the lists, with who cancelled it (cancelledBy) and why, if they say (reason, given to a customer in the email). Its customer can't cancel it once it starts in less than changeNotice hours, only the business can (CONFLICT), except within 10 minutes of booking it, in case of a mistake. Once it has started, only the business can cancel it, until it ends (CONFLICT).",
    response: bookingSchema,
    errors: ['NOT_FOUND', 'CONFLICT'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The booking's id." })
  @HttpCode(HttpStatus.OK)
  @Post(':id/cancel')
  cancel(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser, @Body() dto: CancelBookingDto): Promise<Booking> {
    return this._bookingsService.cancel(me, id, dto)
  }

  /**
   * `POST /bookings/:id/attendance`: says whether the customer came.
   *
   * @param params The id of the booking.
   * @param me The signed-in user.
   * @param dto Whether they came.
   * @returns The booking, `completed` or `no_show`.
   * @throws ApiException `FORBIDDEN` (403) for its customer.
   * @throws ApiException `NOT_FOUND` (404) if there is no such booking for the user.
   * @throws ApiException `CONFLICT` (409) if it is cancelled or hasn't started.
   * @throws ApiException `SLOT_TAKEN` (409) if they came after all, but someone else has the time since.
   */
  @ApiDoc({
    summary: 'Say if the customer came',
    description: "Says whether the customer came, for the people of the business, once the booking has started: came false makes it no_show, and frees what is left of its time; came true makes it completed. Without it, a booking is completed once it's over. Can be changed afterwards, unless someone else was given the time (SLOT_TAKEN). The customer isn't emailed, but sees it.",
    response: bookingSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND', 'CONFLICT', 'SLOT_TAKEN'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The booking's id." })
  @HttpCode(HttpStatus.OK)
  @Post(':id/attendance')
  setAttendance(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser, @Body() dto: SetAttendanceDto): Promise<Booking> {
    return this._bookingsService.setAttendance(me, id, dto)
  }

  //#endregion
}
