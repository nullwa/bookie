import { Body, Controller, Delete, Get, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common'
import { ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger'

import { CreateServiceDto, IdParamsDto, ListServicesDto, UpdateServiceDto, serviceSchema, serviceWithBookingsSchema } from '@bookie/kit'
import type { AuthUser, Service, ServiceWithBookings } from '@bookie/kit'

import { Abilities } from '@/common/decorators/abilities.decorator'
import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { ServicesService } from '@/modules/services/services.service'

/**
 * Routes under `/services`, about what a business offers, for the people of that business.
 * A service's id also says which business it is in. Creating and listing name the business with
 * `businessId`.
 *
 * Each route needs a `service:*` ability. A business the user isn't part of, or its services, answers
 * `NOT_FOUND`, as if it didn't exist. The work is done by {@link ServicesService}.
 */
@ApiTags('Services')
@Abilities('service:view')
@Controller('services')
export class ServicesController {
  constructor(private readonly _servicesService: ServicesService) {}

  //#region Services

  /**
   * `POST /services`: adds a service.
   *
   * @param me The signed-in user.
   * @param dto The new service, and its business.
   * @returns The service.
   * @throws ApiException `FORBIDDEN` (403) without the `service:mod` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business, or one of
   * `staffIds` isn't.
   */
  @ApiDoc({
    summary: 'Create a service',
    description:
      'Adds a service clients can book. duration is in minutes, price in the smallest unit of the business currency: millimes for TND (25000 is 25 TND), cents for EUR and USD (2500 is 25 EUR). staffIds are the people who perform it, by their id in the staff list: the owner, managers or staff. Without it, everyone but the owner does, or the owner if they work alone. As many bookings can be made at once as there are people who perform it. With resourceTypeId (one of GET /resources/types), a booking takes one of the business\'s resources of that type (POST /resources). Without staffIds, that is all it takes, e.g. a table or a court, and nobody performs it (needsStaff false). With staffIds, it takes the time of one of these people too, e.g. a masseur and a room (needsStaff true). Neither can change afterwards. Needs the service:mod ability (the owner and managers have it).',
    status: HttpStatus.CREATED,
    response: serviceSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @Abilities('service:mod')
  @Post()
  create(@CurrentUser() me: AuthUser, @Body() dto: CreateServiceDto): Promise<Service> {
    return this._servicesService.create(me, dto)
  }

  /**
   * `GET /services`: the services of a business.
   *
   * @param query The id of the business.
   * @param me The signed-in user.
   * @returns The services, by name.
   * @throws ApiException `FORBIDDEN` (403) without the `service:view` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business.
   */
  @ApiDoc({
    summary: 'List the services',
    description: 'The services of a business, by name, for the people of that business. Hidden ones are included, with isActive false.',
    response: serviceSchema.array(),
    errors: ['VALIDATION_FAILED', 'FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiQuery({ name: 'businessId', type: 'integer', description: "The business's id." })
  @Get()
  list(@Query() { businessId }: ListServicesDto, @CurrentUser() me: AuthUser): Promise<Service[]> {
    return this._servicesService.list(me, businessId)
  }

  /**
   * `GET /services/:id`: one service.
   *
   * @param params The id of the service.
   * @param me The signed-in user.
   * @returns The service.
   * @throws ApiException `FORBIDDEN` (403) without the `service:view` ability.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, or the user isn't part of its business.
   */
  @ApiDoc({
    summary: 'Get a service',
    description: 'One service of a business, for the people of that business.',
    response: serviceSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The service's id." })
  @Get(':id')
  findOne(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser): Promise<Service> {
    return this._servicesService.findOne(me, id)
  }

  /**
   * `PATCH /services/:id`: changes a service, or who performs it.
   *
   * @param params The id of the service.
   * @param me The signed-in user.
   * @param dto The fields to change.
   * @returns The service as it is now, and its bookings to come whose person doesn't perform it anymore.
   * @throws ApiException `FORBIDDEN` (403) without the `service:mod` ability.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, or the user or one of
   * `staffIds` isn't part of its business.
   */
  @ApiDoc({
    summary: 'Update a service',
    description:
      'Changes a service: only the fields sent. staffIds replaces everyone who performs it, e.g. to hand it from the owner to a manager or a staff member. Bookings to come with someone who no longer performs it are not cancelled: they are listed in bookings, to give to someone else, move or cancel. One nobody has taken goes to someone who does, if possible. Send isActive false to hide it from clients, and null to empty the description. Needs the service:mod ability (the owner and managers have it).',
    response: serviceWithBookingsSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The service's id." })
  @Abilities('service:mod')
  @Patch(':id')
  update(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser, @Body() dto: UpdateServiceDto): Promise<ServiceWithBookings> {
    return this._servicesService.update(me, id, dto)
  }

  /**
   * `DELETE /services/:id`: deletes a service.
   *
   * @param params The id of the service.
   * @param me The signed-in user.
   * @throws ApiException `FORBIDDEN` (403) without the `service:delete` ability.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, or the user isn't part of its business.
   */
  @ApiDoc({
    summary: 'Delete a service',
    description: 'Deletes a service for good. Its past bookings are kept, with its name. Refused while it has bookings to come (CONFLICT). To only stop offering it, set isActive to false instead. Needs the service:delete ability (owners have it).',
    errors: ['FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The service's id." })
  @Abilities('service:delete')
  @Delete(':id')
  remove(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser): Promise<void> {
    return this._servicesService.remove(me, id)
  }

  //#endregion
}
