import { Body, Controller, Delete, Get, HttpStatus, Param, Post, Put, Query } from '@nestjs/common'
import { ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger'

import { CreateDayOffDto, FindAvailabilityDto, IdParamsDto, ListDaysOffDto, ReadOpeningHoursDto, SetOpeningHoursDto, availabilitySchema, dayOffSchema, openingHoursSchema } from '@bookie/kit'
import type { AuthUser, Availability, DayOff, OpeningHours } from '@bookie/kit'

import { Abilities } from '@/common/decorators/abilities.decorator'
import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { AvailabilityService } from '@/modules/availability/availability.service'

/**
 * Routes under `/availability`: when a service can be booked, and the schedules that decide it.
 * - `/availability`: the free times, for anyone signed in, clients included.
 * - `/availability/hours` and `/availability/days-off`: for the people of a business. Reading needs the
 *   `staff:view` ability, changing `staff:mod`.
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
   * @param me The signed-in user.
   * @returns The times, earliest first, and who is free then.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, it is hidden and the user isn't
   * part of its business, or the person doesn't perform it.
   */
  @ApiDoc({
    summary: 'Find free times',
    description:
      "The times a service can start on a date, every 15 minutes from each opening, with the people free to perform it then. Counts the opening hours, the hours of each person, and the days off; times that have passed are left out. date is a day in the business's time zone (timezone in the answer); startsAt and endsAt are in UTC. Empty on a closed day. For anyone signed in; a hidden service answers NOT_FOUND to anyone outside its business.",
    response: availabilitySchema,
    errors: ['VALIDATION_FAILED', 'NOT_FOUND'],
  })
  @ApiQuery({ name: 'serviceId', type: 'integer', description: "The service's id." })
  @ApiQuery({ name: 'date', type: 'string', format: 'date', description: "The day, as YYYY-MM-DD, in the business's time zone." })
  @ApiQuery({ name: 'staffId', type: 'integer', required: false, description: "Someone's id in the staff list, for their free times only." })
  @Get()
  find(@Query() query: FindAvailabilityDto, @CurrentUser() me: AuthUser): Promise<Availability> {
    return this._availabilityService.find(me, query)
  }

  //#endregion

  //#region Opening hours

  /**
   * `GET /availability/hours`: the week of a business, or of someone who works there.
   *
   * @param query The business, and the person if any.
   * @param me The signed-in user.
   * @returns The week, from Monday.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:view` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business, or it has no such
   * staff member.
   */
  @ApiDoc({
    summary: 'Read the opening hours',
    description:
      "The week of a business, or of someone who works there with staffId. weekday goes from 1 (Monday) to 7 (Sunday), and times are in the business's time zone. Someone without hours of their own gets the business's, with inherited true.",
    response: openingHoursSchema,
    errors: ['VALIDATION_FAILED', 'FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiQuery({ name: 'businessId', type: 'integer', description: "The business's id." })
  @ApiQuery({ name: 'staffId', type: 'integer', required: false, description: "Someone's id in the staff list, for their week." })
  @Abilities('staff:view')
  @Get('hours')
  readHours(@Query() query: ReadOpeningHoursDto, @CurrentUser() me: AuthUser): Promise<OpeningHours> {
    return this._availabilityService.readHours(me, query)
  }

  /**
   * `PUT /availability/hours`: replaces the week of a business, or of someone who works there.
   *
   * @param me The signed-in user.
   * @param dto The whole week.
   * @returns The week as it is now.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:mod` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business, or it has no such
   * staff member.
   */
  @ApiDoc({
    summary: 'Set the opening hours',
    description:
      "Replaces the whole week of a business, or of someone who works there with staffId: their hours then count instead of the business's. A day with a break has two ranges, a closed day none. An empty hours closes the business all week, or puts someone back on the business's hours. Needs the staff:mod ability (the owner and managers have it).",
    response: openingHoursSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @Abilities('staff:mod')
  @Put('hours')
  setHours(@CurrentUser() me: AuthUser, @Body() dto: SetOpeningHoursDto): Promise<OpeningHours> {
    return this._availabilityService.setHours(me, dto)
  }

  //#endregion

  //#region Days off

  /**
   * `POST /availability/days-off`: adds days off, for a business or for someone who works there.
   *
   * @param me The signed-in user.
   * @param dto The days off.
   * @returns The days off.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:mod` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business, or it has no such
   * staff member.
   */
  @ApiDoc({
    summary: 'Add days off',
    description:
      "Closes the business on whole days, or marks someone who works there as away with staffId. startsOn and endsOn are both off; give the same date twice for a single day. To change days off, delete them and add new ones. Needs the staff:mod ability (the owner and managers have it).",
    status: HttpStatus.CREATED,
    response: dayOffSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @Abilities('staff:mod')
  @Post('days-off')
  createDayOff(@CurrentUser() me: AuthUser, @Body() dto: CreateDayOffDto): Promise<DayOff> {
    return this._availabilityService.createDayOff(me, dto)
  }

  /**
   * `GET /availability/days-off`: the days off of a business and of its staff.
   *
   * @param query The id of the business.
   * @param me The signed-in user.
   * @returns The days off, by date.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:view` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business.
   */
  @ApiDoc({
    summary: 'List the days off',
    description: 'The days off of a business (staffId null) and of the people who work there, by date, past ones included.',
    response: dayOffSchema.array(),
    errors: ['VALIDATION_FAILED', 'FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiQuery({ name: 'businessId', type: 'integer', description: "The business's id." })
  @Abilities('staff:view')
  @Get('days-off')
  listDaysOff(@Query() { businessId }: ListDaysOffDto, @CurrentUser() me: AuthUser): Promise<DayOff[]> {
    return this._availabilityService.listDaysOff(me, businessId)
  }

  /**
   * `DELETE /availability/days-off/:id`: deletes days off, which are worked again.
   *
   * @param params The id of the days off.
   * @param me The signed-in user.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:mod` ability.
   * @throws ApiException `NOT_FOUND` (404) if there are none, or the user isn't part of their business.
   */
  @ApiDoc({
    summary: 'Delete days off',
    description: 'Deletes days off: the usual hours apply again. Needs the staff:mod ability (the owner and managers have it).',
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: 'The id of the days off.' })
  @Abilities('staff:mod')
  @Delete('days-off/:id')
  removeDayOff(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser): Promise<void> {
    return this._availabilityService.removeDayOff(me, id)
  }

  //#endregion
}
