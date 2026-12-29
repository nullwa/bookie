import { Body, Controller, Delete, Get, HttpStatus, Param, Patch, Post, Put, Query, UploadedFile } from '@nestjs/common'
import { ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger'
import { z } from 'zod'

import { BusinessPhotoParamsDto, BusinessSlugParamsDto, CreateBusinessDto, FindBusinessesDto, IdParamsDto, ListCustomersDto, OrderPhotosDto, UpdateBusinessDto, businessCustomerPageSchema, businessPageSchema, businessPhotoSchema, businessProfileSchema, businessSchema, businessWithStaffSchema } from '@bookie/kit'
import type { AuthUser, Business, BusinessCustomerPage, BusinessPage, BusinessPhoto, BusinessProfile, BusinessWithStaff, UploadedPicture } from '@bookie/kit'

import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { PictureUpload } from '@/common/decorators/picture-upload.decorator'
import { Public } from '@/common/decorators/public.decorator'
import { Roles } from '@/common/decorators/roles.decorator'
import { ApiException } from '@/common/exceptions/api.exception'
import { BusinessesService } from '@/modules/businesses/businesses.service'

/**
 * Routes under `/businesses`: anyone browses them, signed in or not, and each owner manages their own, under `mine`,
 * where their staff sees the customers too.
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
   * `GET /businesses/mine/:id`: one of the signed-in owner's businesses, with its photos and its staff.
   *
   * @param params The id of the business.
   * @param me The signed-in owner.
   * @returns The business, its photos and its staff.
   * @throws ApiException `FORBIDDEN` (403) for any other role.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or it is someone else's.
   */
  @ApiDoc({
    summary: 'Get one of my businesses',
    description: "One of the signed-in owner's businesses, with its photos, and everyone who works for it in staff: the owner first, then the others in the order they were added. Someone else's answers NOT_FOUND.",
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

  //#region Pictures

  /**
   * `PUT /businesses/mine/:id/logo`: changes the logo.
   *
   * @param params The id of the business.
   * @param me The signed-in owner.
   * @param picture The new logo.
   * @returns The business as it is now.
   * @throws ApiException `FORBIDDEN` (403) for any other role.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or it is someone else's.
   * @throws ApiException `PICTURE_INVALID` (400) if it isn't a picture, or is too heavy.
   */
  @ApiDoc({
    summary: 'Change the logo',
    description: "Changes the logo of one of the signed-in owner's businesses: a form with a picture field, a JPEG, PNG or WebP of 5 MB at most. The previous one is deleted. logoUrl is its address, for anyone.",
    response: businessSchema,
    errors: ['PICTURE_INVALID', 'FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The business's id." })
  @PictureUpload()
  @Put('mine/:id/logo')
  async setLogo(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser, @UploadedFile() picture?: UploadedPicture): Promise<Business> {
    return orNotFound(await this._businessesService.setLogo(me.id, id, { picture }))
  }

  /**
   * `DELETE /businesses/mine/:id/logo`: removes the logo.
   *
   * @param params The id of the business.
   * @param me The signed-in owner.
   * @returns The business, without a logo.
   * @throws ApiException `FORBIDDEN` (403) for any other role.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or it is someone else's.
   */
  @ApiDoc({
    summary: 'Remove the logo',
    description: "Removes the logo of one of the signed-in owner's businesses, and deletes the picture. Fine if there is none.",
    response: businessSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The business's id." })
  @Delete('mine/:id/logo')
  async removeLogo(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser): Promise<Business> {
    return orNotFound(await this._businessesService.setLogo(me.id, id, null))
  }

  /**
   * `POST /businesses/mine/:id/photos`: adds a photo.
   *
   * @param params The id of the business.
   * @param me The signed-in owner.
   * @param picture The photo.
   * @returns Every photo of the business, in order.
   * @throws ApiException `FORBIDDEN` (403) for any other role.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or it is someone else's.
   * @throws ApiException `PICTURE_INVALID` (400) if it isn't a picture, or is too heavy.
   * @throws ApiException `PHOTO_LIMIT_REACHED` (409) if the business has 10.
   */
  @ApiDoc({
    summary: 'Add a photo',
    description: "Adds a photo to one of the signed-in owner's businesses, after the others: a form with a picture field, a JPEG, PNG or WebP of 5 MB at most. A business has 10 at most (PHOTO_LIMIT_REACHED).",
    status: HttpStatus.CREATED,
    response: businessPhotoSchema.array(),
    errors: ['PICTURE_INVALID', 'FORBIDDEN', 'NOT_FOUND', 'PHOTO_LIMIT_REACHED'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The business's id." })
  @PictureUpload()
  @Post('mine/:id/photos')
  async addPhoto(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser, @UploadedFile() picture?: UploadedPicture): Promise<BusinessPhoto[]> {
    return orNotFound(await this._businessesService.addPhoto(me.id, id, picture))
  }

  /**
   * `PUT /businesses/mine/:id/photos`: puts the photos in another order.
   *
   * @param params The id of the business.
   * @param me The signed-in owner.
   * @param dto The ids of all the photos, in the new order.
   * @returns Every photo of the business, in order.
   * @throws ApiException `FORBIDDEN` (403) for any other role.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or it is someone else's.
   * @throws ApiException `VALIDATION_FAILED` (400) if a photo is missing, there twice, or not the business's.
   */
  @ApiDoc({
    summary: 'Order the photos',
    description: "Puts the photos of one of the signed-in owner's businesses in another order: photoIds has the id of each of them, once.",
    response: businessPhotoSchema.array(),
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The business's id." })
  @Put('mine/:id/photos')
  async orderPhotos(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser, @Body() dto: OrderPhotosDto): Promise<BusinessPhoto[]> {
    return orNotFound(await this._businessesService.orderPhotos(me.id, id, dto))
  }

  /**
   * `DELETE /businesses/mine/:id/photos/:photoId`: deletes a photo.
   *
   * @param params The ids of the business and of the photo.
   * @param me The signed-in owner.
   * @returns The photos left, in order.
   * @throws ApiException `FORBIDDEN` (403) for any other role.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business or photo, or it is someone else's.
   */
  @ApiDoc({
    summary: 'Delete a photo',
    description: "Deletes a photo of one of the signed-in owner's businesses, for good.",
    response: businessPhotoSchema.array(),
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The business's id." })
  @ApiParam({ name: 'photoId', type: 'integer', description: "The photo's id." })
  @Delete('mine/:id/photos/:photoId')
  async removePhoto(@Param() { id, photoId }: BusinessPhotoParamsDto, @CurrentUser() me: AuthUser): Promise<BusinessPhoto[]> {
    return orNotFound(await this._businessesService.removePhoto(me.id, id, photoId))
  }

  //#endregion

  //#region Customers

  /**
   * `GET /businesses/mine/:id/customers`: who booked at a business, for everyone who works there.
   *
   * @param params The id of the business.
   * @param query The words to look for, if any, and the page.
   * @param me The signed-in user.
   * @returns That page of the customers, by name.
   * @throws ApiException `FORBIDDEN` (403) for a client or an admin.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or the user isn't part of it.
   */
  @ApiDoc({
    summary: 'List the customers',
    description:
      "Whoever booked at a business, with an account or not, by name, 20 per page, for its owner, managers and staff. bookings counts theirs there, past and to come, without the cancelled ones; noShows those they didn't come to; lastVisitAt is the last one they came to. search looks in their name and phone number. See the bookings of one with GET /bookings?businessId=&customerId=. Those who deleted their account aren't listed.",
    response: businessCustomerPageSchema,
    errors: ['VALIDATION_FAILED', 'FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The business's id." })
  @ApiQuery({ name: 'search', type: 'string', required: false, description: 'What to look for, e.g. a name or the end of a number.' })
  @ApiQuery({ name: 'page', type: 'integer', required: false, description: 'The page, from 1.' })
  @Roles('owner', 'manager', 'staff')
  @Get('mine/:id/customers')
  async listCustomers(@Param() { id }: IdParamsDto, @Query() query: ListCustomersDto, @CurrentUser() me: AuthUser): Promise<BusinessCustomerPage> {
    return orNotFound(await this._businessesService.listCustomers(me.id, id, query))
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
    description: "The page of a business: its logo and photos, its opening hours, in its time zone, and the services to book, with their price and the people to choose from (staff, empty when a resource is booked). Then find a service's free times with GET /availability. Hidden services and deactivated people aren't shown. For anyone, without signing in.",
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
 * @template T The business, as its owner or anyone sees it, or a part of it.
 * @param business What the service found.
 * @returns The business.
 * @throws ApiException `NOT_FOUND` (404) if there is none.
 */
function orNotFound<T extends object>(business: T | null): T {
  if (!business) throw new ApiException('NOT_FOUND', 'This business does not exist.')
  return business
}

//#endregion
