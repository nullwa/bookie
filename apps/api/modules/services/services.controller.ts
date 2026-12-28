import { Body, Controller, Delete, Get, HttpStatus, Param, Patch, Post } from '@nestjs/common'
import { ApiParam, ApiTags } from '@nestjs/swagger'

import { CreateServiceDto, IdParamsDto, ServiceParamsDto, UpdateServiceDto, serviceSchema } from '@bookie/kit'
import type { AuthUser, Service } from '@bookie/kit'

import { Abilities } from '@/common/decorators/abilities.decorator'
import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { ServicesService } from '@/modules/services/services.service'

/**
 * Routes under `/businesses/:id/services`, for the people of that business.
 * Each needs a `service:*` ability; a business the user isn't part of answers `NOT_FOUND`, as if it
 * didn't exist. The work is done by {@link ServicesService}.
 */
@ApiTags('Services')
@ApiParam({ name: 'id', type: 'integer', description: "The business's id." })
@Abilities('service:view')
@Controller('businesses/:id/services')
export class ServicesController {
  constructor(private readonly _servicesService: ServicesService) {}

  //#region Services

  /**
   * `POST /businesses/:id/services`: adds a service.
   *
   * @param params The id of the business.
   * @param me The signed-in user.
   * @param dto The new service.
   * @returns The service.
   * @throws ApiException `FORBIDDEN` (403) without the `service:mod` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business, or one of
   * `staffIds` isn't.
   */
  @ApiDoc({
    summary: 'Create a service',
    description:
      'Adds a service clients can book. duration is in minutes, price in the smallest unit of the business currency: millimes for TND (25000 is 25 TND), cents for EUR and USD (2500 is 25 EUR). staffIds are the people who perform it, by their id in the staff list: the owner, managers or staff. Without it, the owner does. Needs the service:mod ability (the owner and managers have it).',
    status: HttpStatus.CREATED,
    response: serviceSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @Abilities('service:mod')
  @Post()
  create(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser, @Body() dto: CreateServiceDto): Promise<Service> {
    return this._servicesService.create(me, id, dto)
  }

  /**
   * `GET /businesses/:id/services`: the services of a business.
   *
   * @param params The id of the business.
   * @param me The signed-in user.
   * @returns The services, by name.
   * @throws ApiException `FORBIDDEN` (403) without the `service:view` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business.
   */
  @ApiDoc({
    summary: 'List the services',
    description: 'The services of a business, by name, for the people of that business. Hidden ones are included, with isActive false.',
    response: serviceSchema.array(),
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @Get()
  list(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser): Promise<Service[]> {
    return this._servicesService.list(me, id)
  }

  /**
   * `GET /businesses/:id/services/:serviceId`: one service.
   *
   * @param params The ids of the business and of the service.
   * @param me The signed-in user.
   * @returns The service.
   * @throws ApiException `FORBIDDEN` (403) without the `service:view` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business, or it has no such service.
   */
  @ApiDoc({
    summary: 'Get a service',
    description: 'One service of a business, for the people of that business.',
    response: serviceSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'serviceId', type: 'integer', description: "The service's id." })
  @Get(':serviceId')
  findOne(@Param() { id, serviceId }: ServiceParamsDto, @CurrentUser() me: AuthUser): Promise<Service> {
    return this._servicesService.findOne(me, id, serviceId)
  }

  /**
   * `PATCH /businesses/:id/services/:serviceId`: changes a service, or who performs it.
   *
   * @param params The ids of the business and of the service.
   * @param me The signed-in user.
   * @param dto The fields to change.
   * @returns The service as it is now.
   * @throws ApiException `FORBIDDEN` (403) without the `service:mod` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business, it has no such
   * service, or one of `staffIds` isn't part of it.
   */
  @ApiDoc({
    summary: 'Update a service',
    description:
      'Changes a service: only the fields sent. staffIds replaces everyone who performs it, e.g. to hand it from the owner to a manager or a staff member. Send isActive false to hide it from clients, and null to empty the description. Needs the service:mod ability (the owner and managers have it).',
    response: serviceSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'serviceId', type: 'integer', description: "The service's id." })
  @Abilities('service:mod')
  @Patch(':serviceId')
  update(@Param() { id, serviceId }: ServiceParamsDto, @CurrentUser() me: AuthUser, @Body() dto: UpdateServiceDto): Promise<Service> {
    return this._servicesService.update(me, id, serviceId, dto)
  }

  /**
   * `DELETE /businesses/:id/services/:serviceId`: deletes a service.
   *
   * @param params The ids of the business and of the service.
   * @param me The signed-in user.
   * @throws ApiException `FORBIDDEN` (403) without the `service:delete` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business, or it has no such service.
   */
  @ApiDoc({
    summary: 'Delete a service',
    description: 'Deletes a service for good. To only stop offering it, set isActive to false instead. Needs the service:delete ability (owners have it).',
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'serviceId', type: 'integer', description: "The service's id." })
  @Abilities('service:delete')
  @Delete(':serviceId')
  remove(@Param() { id, serviceId }: ServiceParamsDto, @CurrentUser() me: AuthUser): Promise<void> {
    return this._servicesService.remove(me, id, serviceId)
  }

  //#endregion
}
