import { Body, Controller, Get, HttpStatus, Patch, Post } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'

import { CreateBusinessDto, UpdateBusinessDto, businessSchema } from '@bookie/kit'
import type { AuthUser, Business } from '@bookie/kit'

import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { Roles } from '@/common/decorators/roles.decorator'
import { ApiException } from '@/common/exceptions/api.exception'
import { BusinessesService } from '@/modules/businesses/businesses.service'

/**
 * Routes under `/businesses`, for owners only: each manages their own business, the only one they can have.
 * The business is found from the signed-in user, never from an id sent by the client. The work is done
 * by {@link BusinessesService}.
 */
@ApiTags('Businesses')
@Roles('owner')
@Controller('businesses')
export class BusinessesController {
  constructor(private readonly _businessesService: BusinessesService) {}

  //#region Owner's business

  /**
   * `POST /businesses`: creates the signed-in owner's business.
   *
   * @param me The signed-in owner.
   * @param dto The new business.
   * @returns The business.
   * @throws ApiException `FORBIDDEN` (403) for any other role.
   * @throws QueryFailedError if the owner already has a business, answered as `BUSINESS_ALREADY_EXISTS` (409).
   */
  @ApiDoc({
    summary: 'Create my business',
    description: "Creates the signed-in owner's business. An owner can have only one. Only the name is required; the time zone is Africa/Tunis unless given.",
    status: HttpStatus.CREATED,
    response: businessSchema,
    errors: ['FORBIDDEN', 'BUSINESS_ALREADY_EXISTS'],
  })
  @Post()
  create(@CurrentUser() me: AuthUser, @Body() dto: CreateBusinessDto): Promise<Business> {
    return this._businessesService.create(me.id, dto)
  }

  /**
   * `GET /businesses/mine`: the signed-in owner's business.
   *
   * @param me The signed-in owner.
   * @returns The business.
   * @throws ApiException `FORBIDDEN` (403) for any other role.
   * @throws ApiException `NOT_FOUND` (404) if they haven't created it yet.
   */
  @ApiDoc({
    summary: 'Get my business',
    description: "The signed-in owner's business, or NOT_FOUND if they haven't created it yet.",
    response: businessSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @Get('mine')
  async mine(@CurrentUser() me: AuthUser): Promise<Business> {
    return orNotFound(await this._businessesService.findByOwner(me.id))
  }

  /**
   * `PATCH /businesses/mine`: changes the signed-in owner's business.
   *
   * @param me The signed-in owner.
   * @param dto The fields to change.
   * @returns The business as it is now.
   * @throws ApiException `FORBIDDEN` (403) for any other role.
   * @throws ApiException `NOT_FOUND` (404) if they haven't created it yet.
   */
  @ApiDoc({
    summary: 'Update my business',
    description: "Changes the signed-in owner's business: only the fields sent. Send null to empty the description, phone or address.",
    response: businessSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @Patch('mine')
  async update(@CurrentUser() me: AuthUser, @Body() dto: UpdateBusinessDto): Promise<Business> {
    return orNotFound(await this._businessesService.updateByOwner(me.id, dto))
  }

  //#endregion
}

//#region Helpers

/**
 * The owner's business, once checked that they have one.
 *
 * @param business What the service found.
 * @returns The business.
 * @throws ApiException `NOT_FOUND` (404) if there is none.
 */
function orNotFound(business: Business | null): Business {
  if (!business) throw new ApiException('NOT_FOUND', "You haven't created your business yet.")
  return business
}

//#endregion
