import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import type { EntityManager } from 'typeorm'

import { PLAN_MAX_BUSINESSES, slugify } from '@bookie/kit'
import type { Business, BusinessWithStaff, CreateBusinessDto, UpdateBusinessDto } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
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
   * A slug no business has, made from a name: `salon`, or `salon-2`, `salon-3`… if it's taken.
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
    const taken = new Set(rows.map(({ slug }) => slug))
    let slug = base
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`
    return slug
  }

  //#endregion
}
