import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common'
import { ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger'

import { CreateResourceDto, CreateResourceTypeDto, IdParamsDto, ListResourcesDto, UpdateResourceDto, UpdateResourceTypeDto, resourceSchema, resourceTypeSchema } from '@bookie/kit'
import type { AuthUser, Resource, ResourceType } from '@bookie/kit'

import { Abilities } from '@/common/decorators/abilities.decorator'
import { ApiDoc } from '@/common/decorators/api-doc.decorator'
import { CurrentUser } from '@/common/decorators/current-user.decorator'
import { Roles } from '@/common/decorators/roles.decorator'
import { ResourcesService } from '@/modules/resources/resources.service'

/**
 * Routes under `/resources`: what customers book, with someone's time or instead of it, e.g. a table, a room or a court.
 * - `/resources/types`: the list of types, the same for every business. Anyone signed in reads it, owners
 *   suggest types, and only admins approve and change them.
 * - `/resources`: a business's own, for the people who work there, with the abilities of the services
 *   (`service:*`), which book them.
 *
 * A business the user isn't part of, or its resources, answers `NOT_FOUND`, as if it didn't exist. The work is
 * done by {@link ResourcesService}.
 */
@ApiTags('Resources')
@Controller('resources')
export class ResourcesController {
  constructor(private readonly _resourcesService: ResourcesService) {}

  //#region Types

  /**
   * `GET /resources/types`: the types of resources.
   *
   * @param me The signed-in user.
   * @returns The types, by name.
   */
  @ApiDoc({
    summary: 'List the types of resources',
    description: 'The types a business can give its resources and services, e.g. Table, Room or Court, by name. The same list for every business, for anyone signed in. An owner also sees the types they suggested that wait for approval, and an admin all of them, with isApproved false.',
    response: resourceTypeSchema.array(),
  })
  @Get('types')
  listTypes(@CurrentUser() me: AuthUser): Promise<ResourceType[]> {
    return this._resourcesService.listTypes(me)
  }

  /**
   * `POST /resources/types`: adds a type, or suggests one.
   *
   * @param me The signed-in user.
   * @param dto The new type.
   * @returns The type.
   * @throws ApiException `FORBIDDEN` (403) for anyone but an admin or an owner.
   * @throws ApiException `CONFLICT` (409) if the name is taken.
   */
  @ApiDoc({
    summary: 'Create or suggest a type of resource',
    description: 'Adds a type to the list every business chooses from. From an admin it can be used at once; from an owner it is a suggestion (isApproved false), which nobody can use until an admin approves it. Its name is unique, suggestions included (CONFLICT).',
    status: HttpStatus.CREATED,
    response: resourceTypeSchema,
    errors: ['FORBIDDEN', 'CONFLICT'],
  })
  @Roles('admin', 'owner')
  @Post('types')
  createType(@CurrentUser() me: AuthUser, @Body() dto: CreateResourceTypeDto): Promise<ResourceType> {
    return this._resourcesService.createType(me, dto)
  }

  /**
   * `POST /resources/types/:id/approve`: approves a type an owner suggested.
   *
   * @param params The id of the type.
   * @returns The type, approved.
   * @throws ApiException `FORBIDDEN` (403) for anyone but an admin.
   * @throws ApiException `NOT_FOUND` (404) if there is no such type.
   */
  @ApiDoc({
    summary: 'Approve a type of resource',
    description: 'Approves a type an owner suggested: every business can then use it. To refuse it, delete it. Approving twice is fine. For admins only.',
    response: resourceTypeSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The type's id." })
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  @Post('types/:id/approve')
  approveType(@Param() { id }: IdParamsDto): Promise<ResourceType> {
    return this._resourcesService.approveType(id)
  }

  /**
   * `PATCH /resources/types/:id`: renames a type.
   *
   * @param params The id of the type.
   * @param dto The new name.
   * @returns The type as it is now.
   * @throws ApiException `FORBIDDEN` (403) for anyone but an admin.
   * @throws ApiException `NOT_FOUND` (404) if there is no such type.
   * @throws ApiException `CONFLICT` (409) if the name is taken.
   */
  @ApiDoc({
    summary: 'Rename a type of resource',
    description: 'Renames a type, for every business that uses it. Its name is unique (CONFLICT). For admins only.',
    response: resourceTypeSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The type's id." })
  @Roles('admin')
  @Patch('types/:id')
  updateType(@Param() { id }: IdParamsDto, @Body() dto: UpdateResourceTypeDto): Promise<ResourceType> {
    return this._resourcesService.updateType(id, dto)
  }

  /**
   * `DELETE /resources/types/:id`: deletes a type.
   *
   * @param params The id of the type.
   * @throws ApiException `FORBIDDEN` (403) for anyone but an admin.
   * @throws ApiException `NOT_FOUND` (404) if there is no such type.
   * @throws ApiException `CONFLICT` (409) while a business uses it.
   */
  @ApiDoc({
    summary: 'Delete a type of resource',
    description: 'Deletes a type from the list, or refuses one an owner suggested. Refused while a resource, a service or an old booking of any business has it (CONFLICT). For admins only.',
    errors: ['FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The type's id." })
  @Roles('admin')
  @Delete('types/:id')
  removeType(@Param() { id }: IdParamsDto): Promise<void> {
    return this._resourcesService.removeType(id)
  }

  //#endregion

  //#region Resources

  /**
   * `POST /resources`: adds a resource.
   *
   * @param me The signed-in user.
   * @param dto The new resource, and its business.
   * @returns The resource.
   * @throws ApiException `FORBIDDEN` (403) without the `service:mod` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business, or there is no such type.
   * @throws ApiException `CONFLICT` (409) if the name is taken there.
   */
  @ApiDoc({
    summary: 'Create a resource',
    description: 'Adds something customers can book, e.g. a table, a room or a court. typeId is one of GET /resources/types: the services of this business with that type book it. capacity is how many people it is for, 1 unless given. Its name is unique in the business (CONFLICT). Needs the service:mod ability (the owner and managers have it).',
    status: HttpStatus.CREATED,
    response: resourceSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  })
  @Abilities('service:mod')
  @Post()
  create(@CurrentUser() me: AuthUser, @Body() dto: CreateResourceDto): Promise<Resource> {
    return this._resourcesService.create(me, dto)
  }

  /**
   * `GET /resources`: the resources of a business.
   *
   * @param query The id of the business.
   * @param me The signed-in user.
   * @returns The resources, by name.
   * @throws ApiException `FORBIDDEN` (403) without the `service:view` ability.
   * @throws ApiException `NOT_FOUND` (404) if the user isn't part of such a business.
   */
  @ApiDoc({
    summary: 'List the resources',
    description: 'The resources of a business, by name, for the people of that business.',
    response: resourceSchema.array(),
    errors: ['VALIDATION_FAILED', 'FORBIDDEN', 'NOT_FOUND'],
  })
  @ApiQuery({ name: 'businessId', type: 'integer', description: "The business's id." })
  @Abilities('service:view')
  @Get()
  list(@Query() { businessId }: ListResourcesDto, @CurrentUser() me: AuthUser): Promise<Resource[]> {
    return this._resourcesService.list(me, businessId)
  }

  /**
   * `PATCH /resources/:id`: changes a resource.
   *
   * @param params The id of the resource.
   * @param me The signed-in user.
   * @param dto The fields to change.
   * @returns The resource as it is now.
   * @throws ApiException `FORBIDDEN` (403) without the `service:mod` ability.
   * @throws ApiException `NOT_FOUND` (404) if there is no such resource, or the user isn't part of its business.
   * @throws ApiException `CONFLICT` (409) if the name is taken, or a booking to come has more guests than
   * the new capacity.
   */
  @ApiDoc({
    summary: 'Update a resource',
    description: 'Changes the name or the capacity of a resource: only the fields sent. Refused if a booking to come has more guests than the new capacity, or if the name is taken (CONFLICT). Needs the service:mod ability (the owner and managers have it).',
    response: resourceSchema,
    errors: ['FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The resource's id." })
  @Abilities('service:mod')
  @Patch(':id')
  update(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser, @Body() dto: UpdateResourceDto): Promise<Resource> {
    return this._resourcesService.update(me, id, dto)
  }

  /**
   * `DELETE /resources/:id`: deletes a resource.
   *
   * @param params The id of the resource.
   * @param me The signed-in user.
   * @throws ApiException `FORBIDDEN` (403) without the `service:delete` ability.
   * @throws ApiException `NOT_FOUND` (404) if there is no such resource, or the user isn't part of its business.
   * @throws ApiException `CONFLICT` (409) while it has bookings to come.
   */
  @ApiDoc({
    summary: 'Delete a resource',
    description: 'Deletes a resource for good. Its past bookings are kept, with its name, which is free again. Refused while it has bookings to come (CONFLICT): move them to another resource first. Needs the service:delete ability (owners have it).',
    errors: ['FORBIDDEN', 'NOT_FOUND', 'CONFLICT'],
  })
  @ApiParam({ name: 'id', type: 'integer', description: "The resource's id." })
  @Abilities('service:delete')
  @Delete(':id')
  remove(@Param() { id }: IdParamsDto, @CurrentUser() me: AuthUser): Promise<void> {
    return this._resourcesService.remove(me, id)
  }

  //#endregion
}
