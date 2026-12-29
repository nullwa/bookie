import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import type { EntityManager } from 'typeorm'

import { BUSINESSES_PER_PAGE, PLAN_MAX_BUSINESSES, RESERVED_SLUGS, slugify } from '@bookie/kit'
import type { Business, BusinessPage, BusinessProfile, BusinessWithStaff, CreateBusinessDto, FindBusinessesDto, UpdateBusinessDto } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { AvailabilityEntity } from '@/modules/availability/entities/availability.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * Reads and writes businesses (`businesses`), within the limit of their owner's plan.
 * Every method returns plain {@link Business} objects, never entities.
 */
@Injectable()
export class BusinessesService {
  constructor(@InjectRepository(BusinessEntity) private readonly _businessRepository: Repository<BusinessEntity>) {}

  //#region Browsing

  /**
   * Finds the businesses anyone can book, by name: those with a service that isn't hidden.
   *
   * @param dto The words to look for, if any, and the page, already validated by `findBusinessesSchema`.
   * @returns That page, empty past the last one. The words are looked for as they are, in any case, in the name, the
   * description, the address and the services' names; without their accents, in the slug.
   */
  async find({ search, page }: FindBusinessesDto): Promise<BusinessPage> {
    const query = this._businessRepository.createQueryBuilder('b').where('EXISTS (SELECT 1 FROM services s WHERE s.business_id = b.id AND s.is_active AND s.deleted_at IS NULL)')
    if (search) {
      const words = `%${search.replace(/[\\%_]/g, '\\$&')}%`
      query.andWhere(
        `(b.name ILIKE :words OR b.description ILIKE :words OR b.address ILIKE :words OR (:slug <> '' AND strpos(b.slug, :slug) > 0)
          OR EXISTS (SELECT 1 FROM services s WHERE s.business_id = b.id AND s.is_active AND s.deleted_at IS NULL AND s.name ILIKE :words))`,
        { words, slug: slugify(search) }
      )
    }
    const [businesses, total] = await query.orderBy('b.name', 'ASC').addOrderBy('b.id', 'ASC').offset((page - 1) * BUSINESSES_PER_PAGE).limit(BUSINESSES_PER_PAGE).getManyAndCount()
    return { businesses: businesses.map((business) => business.toSummary()), page, perPage: BUSINESSES_PER_PAGE, total }
  }

  /**
   * Reads the page of a business: its week, and the services that aren't hidden with who performs them.
   *
   * @param slug The business's slug.
   * @returns The page, or `null` if there is no such business. Deactivated people aren't in it.
   */
  async findProfile(slug: string): Promise<BusinessProfile | null> {
    const business = await this._businessRepository.findOneBy({ slug })
    if (!business) return null
    const { manager } = this._businessRepository
    const { id: businessId, currency } = business
    const [hours, services] = await Promise.all([
      manager.find(AvailabilityEntity, { where: { type: 'hours', businessId }, order: { weekday: 'ASC', opensAt: 'ASC' } }),
      manager.find(ServiceEntity, { where: { businessId, isActive: true }, relations: { staff: { user: true }, resourceType: true }, order: { name: 'ASC', id: 'ASC', staff: { id: 'ASC' } } }),
    ])
    return {
      ...business.toSummary(),
      hours: hours.map((range) => range.toRange()),
      services: services.map((service) => ({
        id: service.id,
        name: service.name,
        description: service.description,
        duration: service.duration,
        price: service.price,
        currency,
        resourceType: service.resourceType && { id: service.resourceType.id, name: service.resourceType.name },
        needsStaff: service.needsStaff(),
        staff: service.staff.filter(({ user }) => user.isActive).map(({ id, user }) => ({ id, firstName: user.firstName, lastName: user.lastName, avatarUrl: user.avatarUrl })),
      })),
    }
  }

  //#endregion

  //#region Owner's businesses

  /**
   * Creates a business for an owner, if their plan allows one more, and puts them on its staff.
   * Locks the owner's row while it counts, so requests sent together can't go over the limit, nor
   * can one slip past a change of plan.
   *
   * @param ownerId The user who will own it.
   * @param dto The new business, already validated by `createBusinessSchema`.
   * @returns The saved business.
   * @throws ApiException `BUSINESS_LIMIT_REACHED` (409) if the owner has as many as their plan allows.
   * @throws ApiException `UNAUTHORIZED` (401) if the owner's account was deleted in the meantime.
   */
  create(ownerId: number, dto: CreateBusinessDto): Promise<Business> {
    return this._businessRepository.manager.transaction(async (manager) => {
      const owner = await manager.findOne(UserEntity, { where: { id: ownerId }, lock: { mode: 'pessimistic_write' } })
      if (!owner) throw new ApiException('UNAUTHORIZED')

      const max = PLAN_MAX_BUSINESSES[owner.plan]
      if (max !== null && (await manager.countBy(BusinessEntity, { ownerId })) >= max) throw new ApiException('BUSINESS_LIMIT_REACHED')

      const business = manager.create(BusinessEntity, dto)
      business.ownerId = ownerId
      business.slug = await this._freeSlug(manager, dto.name)
      await manager.save(business)
      await manager.insert(StaffEntity, { businessId: business.id, userId: ownerId })
      return business.to()
    })
  }

  /**
   * Lists an owner's businesses, oldest first.
   *
   * @param ownerId The owner's id.
   * @returns The businesses, empty if they have none.
   */
  async listByOwner(ownerId: number): Promise<Business[]> {
    const businesses = await this._businessRepository.find({ where: { ownerId }, order: { id: 'ASC' } })
    return businesses.map((business) => business.to())
  }

  /**
   * Finds one of an owner's businesses, with its staff in the order they were added: the owner first.
   *
   * @param ownerId The owner's id.
   * @param id The business's id.
   * @returns The business, or `null` if there is none, or it is someone else's.
   */
  async findByOwner(ownerId: number, id: number): Promise<BusinessWithStaff | null> {
    const business = await this._businessRepository.findOneBy({ id, ownerId })
    if (!business) return null
    const staff = await this._businessRepository.manager.find(StaffEntity, { where: { businessId: id }, relations: { user: true }, order: { id: 'ASC' } })
    return { ...business.to(), staff: staff.map((member) => member.to()) }
  }

  /**
   * Changes one of an owner's businesses: only the fields given.
   * Locks the business, so no service can be priced while the currency changes.
   *
   * @param ownerId The owner's id.
   * @param id The business's id.
   * @param dto The changes, already validated by `updateBusinessSchema`.
   * @returns The business as it is now, or `null` if there is none, or it is someone else's.
   * @throws ApiException `CURRENCY_LOCKED` (409) for another currency once the business has services.
   */
  updateByOwner(ownerId: number, id: number, dto: UpdateBusinessDto): Promise<Business | null> {
    return this._businessRepository.manager.transaction(async (manager) => {
      const business = await manager.findOne(BusinessEntity, { where: { id, ownerId }, lock: { mode: 'pessimistic_write' } })
      if (!business) return null
      if (dto.currency && dto.currency !== business.currency && (await manager.existsBy(ServiceEntity, { businessId: id }))) throw new ApiException('CURRENCY_LOCKED')

      await manager.save(manager.merge(BusinessEntity, business, dto))
      return business.to()
    })
  }

  //#endregion

  //#region Helpers

  /**
   * A slug no business has, made from a name: `salon`, or `salon-2`, `salon-3`… if it's taken or reserved.
   * Businesses are then created one at a time until the transaction ends, so two can't get the same.
   *
   * @param manager The transaction.
   * @param name The business's name.
   * @returns The slug; made from `business` for a name without any Latin letter or digit.
   */
  private async _freeSlug(manager: EntityManager, name: string): Promise<string> {
    await manager.query("SELECT pg_advisory_xact_lock(hashtext('businesses_slug'))")
    const base = slugify(name) || 'business'
    const rows = await manager.query<{ slug: string }[]>('SELECT slug FROM businesses WHERE deleted_at IS NULL AND (slug = $1 OR starts_with(slug, $2))', [base, `${base}-`])
    const taken = new Set<string>([...RESERVED_SLUGS, ...rows.map(({ slug }) => slug)])
    let slug = base
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`
    return slug
  }

  //#endregion
}
