import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, IsNull, MoreThan, Repository } from 'typeorm'

import type { AuthUser, Business, CreateServiceDto, Service, UpdateServiceDto } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { BookingEntity } from '@/modules/bookings/entities/booking.entity'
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
   * @returns The service. The owner performs it unless the request names others.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, the user isn't part of it, or
   * one of `staffIds` isn't.
   */
  async create(me: AuthUser, { businessId, staffIds, ...fields }: CreateServiceDto): Promise<Service> {
    const { ownerId, currency } = await this._staffService.findBusiness(me, businessId)
    const service = this._serviceRepository.create({ ...fields, businessId })
    service.staff = staffIds ? await this._findPerformers(businessId, staffIds) : await this._serviceRepository.manager.findBy(StaffEntity, { businessId, userId: ownerId })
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
    const services = await this._serviceRepository.find({ where: { businessId }, relations: { staff: true }, order: { name: 'ASC', id: 'ASC' } })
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
   * @returns The service as it is now.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, or the user or one of
   * `staffIds` isn't part of its business.
   */
  async update(me: AuthUser, serviceId: number, { staffIds, ...fields }: UpdateServiceDto): Promise<Service> {
    const { service, business } = await this._find(me, serviceId)
    this._serviceRepository.merge(service, fields)
    if (staffIds) service.staff = await this._findPerformers(business.id, staffIds)
    return (await this._serviceRepository.save(service)).to(business.currency)
  }

  /**
   * Deletes a service for good, with its past bookings. Not while it has bookings to come.
   *
   * @param me The signed-in user, someone of the business.
   * @param serviceId The service's id.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, or the user isn't part of
   * its business.
   * @throws ApiException `CONFLICT` (409) while it has bookings to come.
   */
  async remove(me: AuthUser, serviceId: number): Promise<void> {
    const { service } = await this._find(me, serviceId)
    if (await this._serviceRepository.manager.existsBy(BookingEntity, { serviceId, cancelledAt: IsNull(), endsAt: MoreThan(new Date()) })) throw new ApiException('CONFLICT', 'This service has bookings to come: cancel them first, or hide it.')
    await this._serviceRepository.delete({ id: service.id })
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
    const service = await this._serviceRepository.findOne({ where: { id: serviceId }, relations: { staff: true } })
    const business = service && (await this._staffService.findBusinessOrNull(me, service.businessId))
    if (!business) throw new ApiException('NOT_FOUND', 'This service does not exist.')
    return { service, business }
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
