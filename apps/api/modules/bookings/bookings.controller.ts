import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common'
import { ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger'

import { CreateBookingDto, IdParamsDto, ListBookingsDto, UpdateBookingDto, bookingSchema } from '@bookie/kit'
import type { AuthUser, Booking } from '@bookie/kit'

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
   * @throws ApiException `PHONE_REQUIRED` (409) if the user has no phone number and isn't part of the business.
   * @throws ApiException `SLOT_TAKEN` (409) if nobody can perform it then.
   */
  @ApiDoc({
    summary: 'Book a service',
    description:
      "Books a service at one of the times GET /availability gives; any other time gets SLOT_TAKEN. staffId is who performs it: without it, someone free then is chosen. Without customer, the booking is for the signed-in user, who needs a phone number (PHONE_REQUIRED). Clients give it at registration; an owner, or a client who signed up with Google, adds it with PATCH /users/me. It starts pending, and confirms itself after 1 hour (at confirmsAt), or when it starts if that's sooner. The people of the business book for a customer with customer, and their bookings are confirmed at once: the phone number finds the customer, or creates a placeholder with this name. Whoever then signs up with this number, or adds it to their profile, gets all of its bookings. A customer with an account is emailed when their booking is received and once it's confirmed, and when the business moves or cancels it. The business is never emailed.",
    status: HttpStatus.CREATED,
    response: bookingSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND', 'PHONE_REQUIRED', 'SLOT_TAKEN'],
  })
  @Post()
  create(@CurrentUser() me: AuthUser, @Body() dto: CreateBookingDto): Promise<Booking> {
    return this._bookingsService.create(me, dto)
  }

  /**
   * `GET /bookings`: the user's own bookings, or a business's.
   *
   * @param query The id of the business, if any.
   * @param me The signed-in user.
   * @returns The bookings, by date.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business.
   */
  @ApiDoc({
    summary: 'List the bookings',
    description: "The signed-in user's own bookings, in every business. With businessId, all the bookings of that business, for the people who work there. By date, past and cancelled ones included.",
    response: bookingSchema.array(),
    errors: ['VALIDATION_FAILED', 'NOT_FOUND'],
  })
  @ApiQuery({ name: 'businessId', type: 'integer', required: false, description: "The business's id, for its bookings instead of your own." })
  @Get()
  list(@Query() { businessId }: ListBookingsDto, @CurrentUser() me: AuthUser): Promise<Booking[]> {
    return this._bookingsService.list(me, businessId)
  }

  /**
   * `PATCH /bookings/:id`: moves a booking.
   *
   * @param params The id of the booking.
   * @param me The signed-in user.
   * @param dto The new time, the new person, or both.
   * @returns The booking as it is now.
   * @throws ApiException `NOT_FOUND` (404) if there is no such booking for the user, or the person
   * doesn't perform the service.
   * @throws ApiException `CONFLICT` (409) if it is cancelled or has started.
   * @throws ApiException `SLOT_TAKEN` (409) if the person isn't free then.
   */
  @ApiDoc({
    summary: 'Move a booking',
    description: 'Moves a booking to another time (startsAt), another person (staffId), or both, by its customer or the business. Moved by the customer, it is pending again, for 1 hour; by the business, it is confirmed. A cancelled booking, or one that has started, can\'t be moved (CONFLICT).',
    response: bookingSchema,
    errors: ['NOT_FOUND', 'CONFLICT', 'SLOT_TAKEN'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The booking's id." })
  @Patch(':id')
  update(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser, @Body() dto: UpdateBookingDto): Promise<Booking> {
    return this._bookingsService.update(me, id, dto)
  }

  /**
   * `POST /bookings/:id/confirm`: confirms a booking without waiting.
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
    description: 'Confirms a pending booking without waiting for the hour to pass, for the people of the business. Confirming twice is fine.',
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
   * @returns The booking, cancelled.
   * @throws ApiException `NOT_FOUND` (404) if there is no such booking for the user.
   * @throws ApiException `CONFLICT` (409) if it is already cancelled or has started.
   */
  @ApiDoc({
    summary: 'Cancel a booking',
    description: "Cancels a booking, pending or confirmed, by its customer or the business: its time is free again. It stays in the lists. A booking that has started can't be cancelled (CONFLICT).",
    response: bookingSchema,
    errors: ['NOT_FOUND', 'CONFLICT'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The booking's id." })
  @HttpCode(HttpStatus.OK)
  @Post(':id/cancel')
  cancel(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser): Promise<Booking> {
    return this._bookingsService.cancel(me, id)
  }

  //#endregion
}
