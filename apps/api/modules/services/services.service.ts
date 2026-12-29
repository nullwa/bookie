import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, IsNull, MoreThan, Not, Repository } from 'typeorm'

import type { AuthUser, Business, CreateServiceDto, Service, ServiceWithBookings, UpdateServiceDto } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { bookingsToCome, lockTeam, moveUntaken } from '@/common/utils/calendar.util'
import { BookingEntity } from '@/modules/bookings/entities/booking.entity'
import { ResourceTypeEntity } from '@/modules/resources/entities/resource-type.entity'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'
import { StaffService } from '@/modules/staff/staff.service'

/**
 * What a business offers (`services`), and who performs each one.
 * Anyone of the business can: the owner, managers and staff. A business is only visible to its own
 * people ({@link StaffService#findBusiness}): to anyone else it answers `NOT_FOUND`.
 */
@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(ServiceEntity) private readonly _serviceRepository: Repository<ServiceEntity>,
    private readonly _staffService: StaffService
  ) {}

  //#region Services

  /**
   * Adds a service to a business.
   *
   * @param me The signed-in user, someone of the business.
   * @param dto The new service and its business, already validated by `createServiceSchema`.
   * @returns The service. Unless the request names others, everyone but the owner performs it, or the owner
   * if they work alone; one with a type of resource takes someone's time too only if it names them.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, the user isn't part of it, or
   * one of `staffIds` isn't, or there is no such approved type of resource.
   */
  async create(me: AuthUser, { businessId, staffIds, ...fields }: CreateServiceDto): Promise<Service> {
    const { ownerId, currency } = await this._staffService.findBusiness(me, businessId)
    const service = this._serviceRepository.create({ ...fields, businessId, needsBoth: fields.resourceTypeId !== null && staffIds !== undefined })
    service.resourceType = fields.resourceTypeId === null ? null : await this._serviceRepository.manager.findOneBy(ResourceTypeEntity, { id: fields.resourceTypeId, isApproved: true })
    if (fields.resourceTypeId !== null && !service.resourceType) throw new ApiException('NOT_FOUND', 'This type of resource does not exist, or is not approved yet.')
    service.staff = staffIds ? await this._findPerformers(businessId, staffIds) : service.needsStaff() ? await this._defaultPerformers(businessId, ownerId) : []
    return (await this._serviceRepository.save(service)).to(currency)
  }

  /**
   * Lists a business's services, by name, hidden ones included.
   *
   * @param me The signed-in user, someone of the business.
   * @param businessId The business's id.
   * @returns The services, empty if there is none.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or the user isn't part of it.
   */
  async list(me: AuthUser, businessId: number): Promise<Service[]> {
    const { currency } = await this._staffService.findBusiness(me, businessId)
    const services = await this._serviceRepository.find({ where: { businessId }, relations: { staff: true, resourceType: true }, order: { name: 'ASC', id: 'ASC' } })
    return services.map((service) => service.to(currency))
  }

  /**
   * Finds a service.
   *
   * @param me The signed-in user, someone of the business.
   * @param serviceId The service's id.
   * @returns The service.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, or the user isn't part of
   * its business.
   */
  async findOne(me: AuthUser, serviceId: number): Promise<Service> {
    const { service, business } = await this._find(me, serviceId)
    return service.to(business.currency)
  }

  /**
   * Changes a service: only the fields given. `staffIds` replaces everyone who performs it.
   *
   * @param me The signed-in user, someone of the business.
   * @param serviceId The service's id.
   * @param dto The changes, already validated by `updateServiceSchema`.
   * @returns The service as it is now, and its bookings to come whose person doesn't perform it anymore. Those nobody
   * has taken went to someone who does, if anyone was free.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, or the user or one of
   * `staffIds` isn't part of its business.
   * @throws ApiException `VALIDATION_FAILED` (400) for `staffIds` on a service that only takes a resource.
   */
  async update(me: AuthUser, serviceId: number, { staffIds, ...fields }: UpdateServiceDto): Promise<ServiceWithBookings> {
    const { service, business } = await this._find(me, serviceId)
    if (staffIds && !service.needsStaff()) throw new ApiException('VALIDATION_FAILED', 'Nobody performs a service that only takes a resource.')
    this._serviceRepository.merge(service, fields)
    if (staffIds) service.staff = await this._findPerformers(business.id, staffIds)
    const { manager } = this._serviceRepository
    await manager.transaction(async (transaction) => {
      await lockTeam(transaction, business.id)
      await transaction.save(service)
      if (staffIds) await moveUntaken(transaction, business.id)
    })
    const affected = service.needsStaff() ? await bookingsToCome(manager, { serviceId, staffId: Not(In(service.staff.map(({ id }) => id))) }) : []
    return { ...service.to(business.currency), bookings: affected.map((booking) => booking.to()) }
  }

  /**
   * Deletes a service for good. Not while it has bookings to come; past ones are kept, with its name.
   *
   * @param me The signed-in user, someone of the business.
   * @param serviceId The service's id.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, or the user isn't part of
   * its business.
   * @throws ApiException `CONFLICT` (409) while it has bookings to come.
   */
  async remove(me: AuthUser, serviceId: number): Promise<void> {
    const { service } = await this._find(me, serviceId)
    await this._serviceRepository.manager.transaction(async (manager) => {
      await lockTeam(manager, service.businessId)
      if (await manager.existsBy(BookingEntity, { serviceId, cancelledAt: IsNull(), endsAt: MoreThan(new Date()) })) throw new ApiException('CONFLICT', 'This service has bookings to come: cancel them first, or hide it.')
      if (await manager.existsBy(BookingEntity, { serviceId })) await manager.softDelete(ServiceEntity, { id: serviceId })
      else await manager.delete(ServiceEntity, { id: serviceId })
    })
  }

  //#endregion

  //#region Helpers

  /**
   * A service, with the people who perform it, and its business.
   * One of another business answers exactly as an id no service has, so ids tell nothing.
   *
   * @param me The signed-in user.
   * @param serviceId The service's id.
   * @returns The service and the business.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, or the user isn't part of
   * its business.
   */
  private async _find(me: AuthUser, serviceId: number): Promise<{ service: ServiceEntity; business: Business }> {
    const service = await this._serviceRepository.findOne({ where: { id: serviceId }, relations: { staff: true, resourceType: true } })
    const business = service && (await this._staffService.findBusinessOrNull(me, service.businessId))
    if (!business) throw new ApiException('NOT_FOUND', 'This service does not exist.')
    return { service, business }
  }

  /**
   * Who performs a new service when nobody is named.
   *
   * @param businessId The business's id.
   * @param ownerId The owner's account.
   * @returns Everyone but the owner whose account is active; the owner if there is nobody else.
   */
  private async _defaultPerformers(businessId: number, ownerId: number): Promise<StaffEntity[]> {
    const { manager } = this._serviceRepository
    const team = await manager.findBy(StaffEntity, { businessId, userId: Not(ownerId), user: { isActive: true } })
    return team.length ? team : manager.findBy(StaffEntity, { businessId, userId: ownerId })
  }

  /**
   * The people of a business with these ids.
   *
   * @param businessId The business's id.
   * @param staffIds Their places in the business; the same one twice is fine.
   * @returns All of them.
   * @throws ApiException `NOT_FOUND` (404) if one of them isn't in this business.
   */
  private async _findPerformers(businessId: number, staffIds: number[]): Promise<StaffEntity[]> {
    const ids = [...new Set(staffIds)]
    const staff = await this._serviceRepository.manager.findBy(StaffEntity, { businessId, id: In(ids) })
    if (staff.length !== ids.length) throw new ApiException('NOT_FOUND', 'One of these staff members does not exist.')
    return staff
  }

  //#endregion
}
