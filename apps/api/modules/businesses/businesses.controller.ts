import { Body, Controller, Get, HttpStatus, Param, Patch, Post } from '@nestjs/common'
import { ApiParam, ApiTags } from '@nestjs/swagger'
import { z } from 'zod'

import { CreateBusinessDto, IdParamsDto, UpdateBusinessDto, businessSchema, businessWithStaffSchema } from '@bookie/kit'
import type { AuthUser, Business, BusinessWithStaff } from '@bookie/kit'

import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { Roles } from '@/common/decorators/roles.decorator'
import { ApiException } from '@/common/exceptions/api.exception'
import { BusinessesService } from '@/modules/businesses/businesses.service'

/**
 * Routes under `/businesses`, for owners only: each manages their own businesses.
 * They have one, or several on the Enterprise plan. Someone else's business answers `NOT_FOUND`, as if
 * it didn't exist. The work is done by {@link BusinessesService}.
 */
@ApiTags('Businesses')
@Roles('owner')
@Controller('businesses')
export class BusinessesController {
  constructor(private readonly _businessesService: BusinessesService) {}

  //#region Owner's businesses

  /**
   * `POST /businesses`: creates a business for the signed-in owner.
   *
   * @param me The signed-in owner.
   * @param dto The new business.
   * @returns The business.
   * @throws ApiException `FORBIDDEN` (403) for any other role.
   * @throws ApiException `BUSINESS_LIMIT_REACHED` (409) if they have as many as their plan allows.
   */
  @ApiDoc({
    summary: 'Create a business',
    description: 'Creates a business for the signed-in owner. The standard plan allows one, the enterprise plan any number. Only the name is required; the time zone is Africa/Tunis and the currency TND unless given.',
    status: HttpStatus.CREATED,
    response: businessSchema,
    errors: ['FORBIDDEN', 'BUSINESS_LIMIT_REACHED'],
  })
  @Post()
  create(@CurrentUser() me: AuthUser, @Body() dto: CreateBusinessDto): Promise<Business> {
    return this._businessesService.create(me.id, dto)
  }

  /**
   * `GET /businesses/mine`: the signed-in owner's businesses, oldest first.
   *
   * @param me The signed-in owner.
   * @returns The businesses, empty if they haven't created any.
   * @throws ApiException `FORBIDDEN` (403) for any other role.
   */
  @ApiDoc({
    summary: 'List my businesses',
    description: "The signed-in owner's businesses, oldest first. Empty if they haven't created any.",
    response: z.array(businessSchema),
    errors: ['FORBIDDEN'],
  })
  @Get('mine')
  listMine(@CurrentUser() me: AuthUser): Promise<Business[]> {
    return this._businessesService.listByOwner(me.id)
  }

  /**
   * `GET /businesses/mine/:id`: one of the signed-in owner's businesses, with its staff.
   *
   * @param params The id of the business.
   * @param me The signed-in owner.
   * @returns The business and its staff.
   * @throws ApiException `FORBIDDEN` (403) for any other role.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or it is someone else's.
   */
  @ApiDoc({
    summary: 'Get one of my businesses',
    description: "One of the signed-in owner's businesses, with everyone who works for it in staff: the owner first, then the others in the order they were added. Someone else's answers NOT_FOUND.",
    response: businessWithStaffSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The business's id." })
  @Get('mine/:id')
  async findMine(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser): Promise<BusinessWithStaff> {
    return orNotFound(await this._businessesService.findByOwner(me.id, id))
  }

  /**
   * `PATCH /businesses/mine/:id`: changes one of the signed-in owner's businesses.
   *
   * @param params The id of the business.
   * @param me The signed-in owner.
   * @param dto The fields to change.
   * @returns The business as it is now.
   * @throws ApiException `FORBIDDEN` (403) for any other role.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or it is someone else's.
   * @throws ApiException `CURRENCY_LOCKED` (409) for another currency once the business has services.
   */
  @ApiDoc({
    summary: 'Update one of my businesses',
    description:
      "Changes one of the signed-in owner's businesses: only the fields sent. Send null to empty the description, phone or address. The currency can only change while the business has no services (CURRENCY_LOCKED): their prices are in it.",
    response: businessSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND', 'CURRENCY_LOCKED'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The business's id." })
  @Patch('mine/:id')
  async updateMine(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser, @Body() dto: UpdateBusinessDto): Promise<Business> {
    return orNotFound(await this._businessesService.updateByOwner(me.id, id, dto))
  }

  //#endregion
}

//#region Helpers

/**
 * The business found, once checked that there is one.
 *
 * @template T The business, with or without its staff.
 * @param business What the service found.
 * @returns The business.
 * @throws ApiException `NOT_FOUND` (404) if there is none.
 */
function orNotFound<T extends Business>(business: T | null): T {
  if (!business) throw new ApiException('NOT_FOUND', 'This business does not exist.')
  return business
}

//#endregion
