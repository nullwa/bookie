import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import type { Business, CreateBusinessDto, UpdateBusinessDto } from '@bookie/kit'

import { BusinessEntity } from '@/modules/businesses/entities/business.entity'

/**
 * Reads and writes businesses (`businesses`), one per owner.
 * Every method returns plain {@link Business} objects, never entities.
 */
@Injectable()
export class BusinessesService {
  constructor(@InjectRepository(BusinessEntity) private readonly _businessRepository: Repository<BusinessEntity>) {}

  //#region Owner's business

  /**
   * Creates an owner's business.
   * The database allows one per owner, so of two requests sent together only one succeeds.
   *
   * @param ownerId The user who will own it.
   * @param dto The new business, already validated by `createBusinessSchema`.
   * @returns The saved business.
   * @throws QueryFailedError on the `businesses_owner_id_unique` constraint when the owner already has
   * one; the exception filter answers it as `BUSINESS_ALREADY_EXISTS` (`PG_CONSTRAINT_ERRORS` in `@bookie/kit`).
   */
  async create(ownerId: number, dto: CreateBusinessDto): Promise<Business> {
    const business = this._businessRepository.create(dto)
    business.ownerId = ownerId
    return (await this._businessRepository.save(business)).to()
  }

  /**
   * Finds an owner's business.
   *
   * @param ownerId The owner's id.
   * @returns The business, or `null` if they have none.
   */
  async findByOwner(ownerId: number): Promise<Business | null> {
    const business = await this._businessRepository.findOneBy({ ownerId })
    return business?.to() ?? null
  }

  /**
   * Changes an owner's business: only the fields given.
   *
   * @param ownerId The owner's id.
   * @param dto The changes, already validated by `updateBusinessSchema`.
   * @returns The business as it is now, or `null` if they have none.
   */
  async updateByOwner(ownerId: number, dto: UpdateBusinessDto): Promise<Business | null> {
    const business = await this._businessRepository.findOneBy({ ownerId })
    if (!business) return null

    return (await this._businessRepository.save(this._businessRepository.merge(business, dto))).to()
  }

  //#endregion
}
