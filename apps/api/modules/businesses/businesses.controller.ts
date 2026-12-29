import { Body, Controller, Get, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common'
import { ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger'
import { z } from 'zod'

import { BusinessSlugParamsDto, CreateBusinessDto, FindBusinessesDto, IdParamsDto, UpdateBusinessDto, businessPageSchema, businessProfileSchema, businessSchema, businessWithStaffSchema } from '@bookie/kit'
import type { AuthUser, Business, BusinessPage, BusinessProfile, BusinessSummary, BusinessWithStaff } from '@bookie/kit'

import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { Public } from '@/common/decorators/public.decorator'
import { Roles } from '@/common/decorators/roles.decorator'
import { ApiException } from '@/common/exceptions/api.exception'
import { BusinessesService } from '@/modules/businesses/businesses.service'

/**
 * Routes under `/businesses`: anyone browses them, signed in or not, and each owner manages their own, under `mine`.
 * An owner has one, or several on the Enterprise plan. Someone else's business answers `NOT_FOUND`, as if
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

  //#region Browsing

  /**
   * `GET /businesses`: the businesses anyone can book.
   *
   * @param query The words to look for, if any, and the page.
   * @returns That page of the businesses, by name.
   */
  @ApiDoc({
    summary: 'Browse the businesses',
    description: 'The businesses with something to book, by name, 20 per page. search looks in their name, description and address, and in the names of their services. total counts those of every page. For anyone, without signing in.',
    response: businessPageSchema,
    errors: ['VALIDATION_FAILED'],
  })
  @ApiQuery({ name: 'search', type: 'string', required: false, description: 'What to look for, e.g. massage.' })
  @ApiQuery({ name: 'page', type: 'integer', required: false, description: 'The page, from 1.' })
  @Public()
  @Get()
  find(@Query() query: FindBusinessesDto): Promise<BusinessPage> {
    return this._businessesService.find(query)
  }

  /**
   * `GET /businesses/:slug`: the page of a business.
   * Declared after `mine`, which no slug can be.
   *
   * @param params The business's slug.
   * @returns The business, its week and its services.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business.
   */
  @ApiDoc({
    summary: 'See a business',
    description: "The page of a business: its opening hours, in its time zone, and the services to book, with their price and the people to choose from (staff, empty when a resource is booked). Then find a service's free times with GET /availability. Hidden services and deactivated people aren't shown. For anyone, without signing in.",
    response: businessProfileSchema,
    errors: ['VALIDATION_FAILED', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'slug', type: 'string', description: "The business's slug, e.g. salon-yasmine." })
  @Public()
  @Get(':slug')
  async findProfile(@Param() { slug }: BusinessSlugParamsDto): Promise<BusinessProfile> {
    return orNotFound(await this._businessesService.findProfile(slug))
  }

  //#endregion
}

//#region Helpers

/**
 * The business found, once checked that there is one.
 *
 * @template T The business, as its owner or anyone sees it.
 * @param business What the service found.
 * @returns The business.
 * @throws ApiException `NOT_FOUND` (404) if there is none.
 */
function orNotFound<T extends BusinessSummary>(business: T | null): T {
  if (!business) throw new ApiException('NOT_FOUND', 'This business does not exist.')
  return business
}

//#endregion
