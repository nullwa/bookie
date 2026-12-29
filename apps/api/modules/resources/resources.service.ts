import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { IsNull, MoreThan, Repository } from 'typeorm'
import type { EntityManager } from 'typeorm'

import type { AuthUser, CreateResourceDto, CreateResourceTypeDto, Resource, ResourceType, UpdateResourceDto, UpdateResourceTypeDto } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { lockTeam } from '@/common/utils/calendar.util'
import { AvailabilityEntity } from '@/modules/availability/entities/availability.entity'
import { BookingEntity } from '@/modules/bookings/entities/booking.entity'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffService } from '@/modules/staff/staff.service'
import { ResourceTypeEntity } from '@/modules/resources/entities/resource-type.entity'
import { ResourceEntity } from '@/modules/resources/entities/resource.entity'

/**
 * What businesses have customers book instead of someone's time (`resources`): tables, rooms, courts...
 * The admins keep the list of types (`resource_types`), the same for every business, and approve those owners
 * suggest; each business defines its own resources.
 *
 * A business is only visible to its own people ({@link StaffService#findBusiness}): to anyone else it
 * answers `NOT_FOUND`.
 */
@Injectable()
export class ResourcesService {
  constructor(
    @InjectRepository(ResourceTypeEntity) private readonly _typeRepository: Repository<ResourceTypeEntity>,
    @InjectRepository(ResourceEntity) private readonly _resourceRepository: Repository<ResourceEntity>,
    private readonly _staffService: StaffService
  ) {}

  //#region Types

  /**
   * Lists the types of resources, by name.
   * The approved ones, and those the user suggested; every one for an admin.
   *
   * @param me The signed-in user, of any role.
   * @returns The types.
   */
  async listTypes(me: AuthUser): Promise<ResourceType[]> {
    const where = me.role === 'admin' ? {} : [{ isApproved: true }, { suggestedById: me.id }]
    return (await this._typeRepository.find({ where, order: { name: 'ASC' } })).map((type) => type.to())
  }

  /**
   * Adds a type to the list. An owner's waits for an admin to approve it.
   *
   * @param me The signed-in admin or owner.
   * @param dto The new type, already validated by `createResourceTypeSchema`.
   * @returns The type.
   * @throws QueryFailedError when the name is taken; the exception filter answers it as `CONFLICT`.
   */
  async createType(me: AuthUser, dto: CreateResourceTypeDto): Promise<ResourceType> {
    const isApproved = me.role === 'admin'
    return (await this._typeRepository.save(this._typeRepository.create({ name: dto.name, isApproved, suggestedById: isApproved ? null : me.id }))).to()
  }

  /**
   * Approves a type an owner suggested: every business can use it. Approving twice is fine.
   *
   * @param typeId The type's id.
   * @returns The type, approved.
   * @throws ApiException `NOT_FOUND` (404) if there is no such type.
   */
  async approveType(typeId: number): Promise<ResourceType> {
    return (await this._typeRepository.save(Object.assign(await this._findType(typeId), { isApproved: true }))).to()
  }

  /**
   * Renames a type, for every business that uses it.
   *
   * @param typeId The type's id.
   * @param dto The new name, already validated by `updateResourceTypeSchema`.
   * @returns The type as it is now.
   * @throws ApiException `NOT_FOUND` (404) if there is no such type.
   * @throws QueryFailedError when the name is taken; the exception filter answers it as `CONFLICT`.
   */
  async updateType(typeId: number, dto: UpdateResourceTypeDto): Promise<ResourceType> {
    return (await this._typeRepository.save(Object.assign(await this._findType(typeId), dto))).to()
  }

  /**
   * Deletes a type from the list, or refuses a suggestion. Not while a business uses it.
   *
   * @param typeId The type's id.
   * @throws ApiException `NOT_FOUND` (404) if there is no such type.
   * @throws ApiException `CONFLICT` (409) while a resource or a service has it, even a deleted one that old
   * bookings show.
   */
  async removeType(typeId: number): Promise<void> {
    await this._findType(typeId)
    const { manager } = this._typeRepository
    const isUsed = (await manager.exists(ResourceEntity, { where: { typeId }, withDeleted: true })) || (await manager.exists(ServiceEntity, { where: { resourceTypeId: typeId }, withDeleted: true }))
    if (isUsed) throw new ApiException('CONFLICT', 'Some businesses use this type, or have old bookings with it.')
    await this._typeRepository.delete({ id: typeId })
  }

  //#endregion

  //#region Resources

  /**
   * Adds a resource to a business.
   *
   * @param me The signed-in user, someone of the business.
   * @param dto The new resource and its business, already validated by `createResourceSchema`.
   * @returns The resource.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, the user isn't part of it, or there
   * is no such approved type.
   * @throws QueryFailedError when the name is taken in this business; the exception filter answers it as
   * `CONFLICT`.
   */
  async create(me: AuthUser, dto: CreateResourceDto): Promise<Resource> {
    await this._staffService.findBusiness(me, dto.businessId)
    const resource = this._resourceRepository.create(dto)
    resource.type = await this._findType(dto.typeId)
    if (!resource.type.isApproved) throw new ApiException('NOT_FOUND', 'This type of resource does not exist, or is not approved yet.')
    return (await this._resourceRepository.save(resource)).to()
  }

  /**
   * Lists the resources of a business, by name.
   *
   * @param me The signed-in user, someone of the business.
   * @param businessId The business's id.
   * @returns The resources, empty if there is none.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or the user isn't part of it.
   */
  async list(me: AuthUser, businessId: number): Promise<Resource[]> {
    await this._staffService.findBusiness(me, businessId)
    return (await this._resourceRepository.find({ where: { businessId }, relations: { type: true }, order: { name: 'ASC' } })).map((resource) => resource.to())
  }

  /**
   * Changes a resource: only the fields given.
   *
   * @param me The signed-in user, someone of the business.
   * @param resourceId The resource's id.
   * @param dto The changes, already validated by `updateResourceSchema`.
   * @returns The resource as it is now.
   * @throws ApiException `NOT_FOUND` (404) if there is no such resource, or the user isn't part of its business.
   * @throws ApiException `CONFLICT` (409) if a booking to come has more guests than the new capacity.
   * @throws QueryFailedError when the name is taken in this business; the exception filter answers it as
   * `CONFLICT`.
   */
  update(me: AuthUser, resourceId: number, dto: UpdateResourceDto): Promise<Resource> {
    return this._change(me, resourceId, async (manager, resource) => {
      if (dto.capacity !== undefined && (await this._isBooked(manager, resourceId, dto.capacity))) throw new ApiException('CONFLICT', 'This resource has bookings to come for more guests: move them first.')
      return (await manager.save(Object.assign(resource, dto))).to()
    })
  }

  /**
   * Deletes a resource for good, with its past bookings. Not while it has bookings to come.
   *
   * @param me The signed-in user, someone of the business.
   * @param resourceId The resource's id.
   * @throws ApiException `NOT_FOUND` (404) if there is no such resource, or the user isn't part of its business.
   * @throws ApiException `CONFLICT` (409) while it has bookings to come.
   */
  remove(me: AuthUser, resourceId: number): Promise<void> {
    return this._change(me, resourceId, async (manager) => {
      if (await this._isBooked(manager, resourceId)) throw new ApiException('CONFLICT', 'This resource has bookings to come: move or cancel them first.')
      await manager.delete(AvailabilityEntity, { resourceId })
      if (await manager.existsBy(BookingEntity, { resourceId })) await manager.softDelete(ResourceEntity, { id: resourceId })
      else await manager.delete(ResourceEntity, { id: resourceId })
    })
  }

  //#endregion

  //#region Helpers

  /**
   * Finds a type.
   *
   * @param typeId The type's id.
   * @returns The type.
   * @throws ApiException `NOT_FOUND` (404) if there is none.
   */
  private async _findType(typeId: number): Promise<ResourceTypeEntity> {
    const type = await this._typeRepository.findOneBy({ id: typeId })
    if (!type) throw new ApiException('NOT_FOUND', 'This type of resource does not exist.')
    return type
  }

  /**
   * Changes a resource in one transaction, while nobody can book it.
   * One of another business answers exactly as an id no resource has, so ids tell nothing.
   *
   * @param me The signed-in user.
   * @param resourceId The resource's id.
   * @param change Makes the change, given the transaction and the resource.
   * @returns What the change gives.
   * @throws ApiException `NOT_FOUND` (404) if there is no such resource, or the user isn't part of its business.
   */
  private async _change<T>(me: AuthUser, resourceId: number, change: (manager: EntityManager, resource: ResourceEntity) => Promise<T>): Promise<T> {
    const resource = await this._resourceRepository.findOne({ where: { id: resourceId }, relations: { type: true } })
    if (!resource || !(await this._staffService.findBusinessOrNull(me, resource.businessId))) throw new ApiException('NOT_FOUND', 'This resource does not exist.')
    return this._resourceRepository.manager.transaction(async (manager) => {
      await lockTeam(manager, resource.businessId)
      return change(manager, resource)
    })
  }

  /**
   * Whether a resource has bookings to come.
   *
   * @param manager The transaction.
   * @param resourceId The resource's id.
   * @param guests Only count those for more guests than this.
   * @returns `true` if there is at least one, `false` otherwise.
   */
  private _isBooked(manager: EntityManager, resourceId: number, guests = 0): Promise<boolean> {
    return manager.existsBy(BookingEntity, { resourceId, guests: MoreThan(guests), cancelledAt: IsNull(), endsAt: MoreThan(new Date()) })
  }

  //#endregion
}
