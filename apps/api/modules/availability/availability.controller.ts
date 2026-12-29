import { Body, Controller, Delete, Get, HttpStatus, Param, Post, Put, Query } from '@nestjs/common'
import { ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger'

import { CreateBlockedTimeDto, FindAvailabilityDto, IdParamsDto, ListBlockedTimesDto, ReadOpeningHoursDto, SetOpeningHoursDto, availabilitySchema, blockedTimeSchema, openingHoursSchema } from '@bookie/kit'
import type { AuthUser, Availability, BlockedTime, OpeningHours } from '@bookie/kit'

import { Abilities } from '@/common/decorators/abilities.decorator'
import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { OptionalAuth } from '@/common/decorators/optional-auth.decorator'
import { AvailabilityService } from '@/modules/availability/availability.service'

/**
 * Routes under `/availability`: when a service can be booked, and the calendar of the business that decides it.
 * - `/availability`: the free times, for anyone, signed in or not.
 * - `/availability/hours` and `/availability/blocked`: for the people of a business. Reading needs the
 *   `staff:view` ability, changing `staff:mod`; anyone there can block their own time.
 *
 * A business the user isn't part of answers `NOT_FOUND`, as if it didn't exist. The work is done by
 * {@link AvailabilityService}.
 */
@ApiTags('Availability')
@Controller('availability')
export class AvailabilityController {
  constructor(private readonly _availabilityService: AvailabilityService) {}

  //#region Availability

  /**
   * `GET /availability`: the times a service can start on a date.
   *
   * @param query The service, the date, and the person if any.
   * @param me The signed-in user, or `undefined` for a visitor.
   * @returns The times, earliest first, and who is free then.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, it is hidden and the user isn't
   * part of its business, or the person doesn't perform it.
   */
  @ApiDoc({
    summary: 'Find free times',
    description:
      "The times a service can start on a date, every 15 minutes from each opening, with the people free to perform it then. Counts the opening hours and the times blocked in the calendar, for the whole business or for one person, and the bookings; times that have passed are left out, and those further ahead than the business allows (maxDaysAhead), but for the people of the business. date is a day in the business's time zone (timezone in the answer); startsAt and endsAt are in UTC. The times are those that start on that date: a night open until 02:00 gives its last ones on the next date. For a service that takes a resource, one must be free too, for guests, 1 unless given; staffIds is empty if nobody performs it. Empty on a closed day. For anyone, without signing in; booking a time needs an account. A hidden service answers NOT_FOUND, but to the people of its business, signed in.",
    response: availabilitySchema,
    errors: ['VALIDATION_FAILED', 'NOT_FOUND'],
  })
  @ApiQuery({ name: 'serviceId', type: 'integer', description: "The service's id." })
  @ApiQuery({ name: 'date', type: 'string', format: 'date', description: "The day, as YYYY-MM-DD, in the business's time zone." })
  @ApiQuery({ name: 'staffId', type: 'integer', required: false, description: "Someone's id in the staff list, for their free times only." })
  @ApiQuery({ name: 'guests', type: 'integer', required: false, description: 'How many people come, for a resource.' })
  @OptionalAuth()
  @Get()
  find(@Query() query: FindAvailabilityDto, @CurrentUser() me: AuthUser | undefined): Promise<Availability> {
    return this._availabilityService.find(me, query)
  }

  //#endregion

  //#region Opening hours

  /**
   * `GET /availability/hours`: the week of a business.
   *
   * @param query The id of the business.
   * @param me The signed-in user.
   * @returns The week, from Monday, and the bookings to come outside of it.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:view` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business.
   */
  @ApiDoc({
    summary: 'Read the opening hours',
    description: "The week of a business. weekday goes from 1 (Monday) to 7 (Sunday), and times are in the business's time zone. bookings are those to come outside these hours, to move or cancel.",
    response: openingHoursSchema,
    errors: ['VALIDATION_FAILED', 'FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiQuery({ name: 'businessId', type: 'integer', description: "The business's id." })
  @Abilities('staff:view')
  @Get('hours')
  readHours(@Query() { businessId }: ReadOpeningHoursDto, @CurrentUser() me: AuthUser): Promise<OpeningHours> {
    return this._availabilityService.readHours(me, businessId)
  }

  /**
   * `PUT /availability/hours`: replaces the week of a business.
   *
   * @param me The signed-in user.
   * @param dto The whole week.
   * @returns The week as it is now, and the bookings to come outside of it.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:mod` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business.
   */
  @ApiDoc({
    summary: 'Set the opening hours',
    description: 'Replaces the whole week of a business. A day with a break has two ranges, a closed day none; a range that closes after midnight has a closesAt no later than its opensAt (18:00 to 02:00, on the weekday it opens). Ranges can\'t overlap; an empty hours closes the business all week. Bookings to come outside the new hours are not cancelled: they are listed in bookings, to move or cancel. Needs the staff:mod ability (the owner and managers have it).',
    response: openingHoursSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @Abilities('staff:mod')
  @Put('hours')
  setHours(@CurrentUser() me: AuthUser, @Body() dto: SetOpeningHoursDto): Promise<OpeningHours> {
    return this._availabilityService.setHours(me, dto)
  }

  //#endregion

  //#region Blocked time

  /**
   * `POST /availability/blocked`: blocks a time in a business's calendar.
   *
   * @param me The signed-in user.
   * @param dto The time, and who it is for.
   * @returns The blocked time, and the bookings to come during it.
   * @throws ApiException `VALIDATION_FAILED` (400) for a time in the past, or a person's outside the
   * opening hours.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:mod` ability, unless it is for the user.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business, or it has no such
   * staff member or resource.
   */
  @ApiDoc({
    summary: 'Block a time',
    description:
      "Blocks a time in a business's calendar, so nobody can book it: an hour, an afternoon, weeks of holidays. For the whole business, for one person with staffId (their id in the staff list), or for one resource with resourceId, never both. An owner's own time is blocked in all of their businesses. startsAt and endsAt take an offset (2027-01-04T14:00:00+01:00, or Z for UTC), or are two dates to block whole days, endsAt included: 2027-01-04 twice blocks that day. With weekly, the same time is blocked every week from then on, until it's deleted; it then lasts a week at most. Bookings already made then are not cancelled: they are listed in bookings, to move or cancel. One nobody has taken goes to someone else if possible. Nothing can be blocked in the past, but today can still be blocked whole. One person's time must be within the opening hours: it starts and ends while the business is open, on the same day or night, or covers whole days with at least one the business opens on (VALIDATION_FAILED otherwise). The owner and managers (staff:mod) block anyone's time, a resource and the whole business, staff only their own time.",
    status: HttpStatus.CREATED,
    response: blockedTimeSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @Abilities('staff:view')
  @Post('blocked')
  block(@CurrentUser() me: AuthUser, @Body() dto: CreateBlockedTimeDto): Promise<BlockedTime> {
    return this._availabilityService.block(me, dto)
  }

  /**
   * `GET /availability/blocked`: the blocked times of a business.
   *
   * @param query The id of the business.
   * @param me The signed-in user.
   * @returns The blocked times, by date.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:view` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business.
   */
  @ApiDoc({
    summary: 'List the blocked times',
    description: 'The times blocked in the calendar of a business, for everyone (staffId and resourceId null), one person or one resource, by date, past ones included. bookings are those to come at a blocked time, to move or cancel.',
    response: blockedTimeSchema.array(),
    errors: ['VALIDATION_FAILED', 'FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiQuery({ name: 'businessId', type: 'integer', description: "The business's id." })
  @Abilities('staff:view')
  @Get('blocked')
  listBlocked(@Query() { businessId }: ListBlockedTimesDto, @CurrentUser() me: AuthUser): Promise<BlockedTime[]> {
    return this._availabilityService.listBlocked(me, businessId)
  }

  /**
   * `DELETE /availability/blocked/:id`: unblocks a time.
   *
   * @param params The id of the blocked time.
   * @param me The signed-in user.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:mod` ability, unless it is for the user.
   * @throws ApiException `NOT_FOUND` (404) if there is none, or the user isn't part of its business.
   */
  @ApiDoc({
    summary: 'Unblock a time',
    description: "Deletes a blocked time: it can be booked again. The owner and managers (staff:mod) unblock anyone's time, staff only their own.",
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'The id of the blocked time.' })
  @Abilities('staff:view')
  @Delete('blocked/:id')
  unblock(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser): Promise<void> {
    return this._availabilityService.unblock(me, id)
  }

  //#endregion
}
