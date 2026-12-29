import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import type { EntityManager } from 'typeorm'

import { BUSINESSES_PER_PAGE, BUSINESS_MAX_PHOTOS, CUSTOMERS_PER_PAGE, PLAN_MAX_BUSINESSES, RESERVED_SLUGS, slugify } from '@bookie/kit'
import type { Business, BusinessCustomer, BusinessCustomerPage, BusinessPage, BusinessPhoto, BusinessProfile, BusinessWithStaff, CreateBusinessDto, FindBusinessesDto, ListCustomersDto, OrderPhotosDto, UpdateBusinessDto, UploadedPicture } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { containing } from '@/common/utils/search.util'
import { AvailabilityEntity } from '@/modules/availability/entities/availability.entity'
import { BusinessPhotoEntity } from '@/modules/businesses/entities/business-photo.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { PicturesService } from '@/modules/pictures/pictures.service'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * Reads and writes businesses (`businesses`), within the limit of their owner's plan.
 * Every method returns plain {@link Business} objects, never entities.
 */
@Injectable()
export class BusinessesService {
  /**
   * Gets what the service needs from Nest.
   *
   * @param _businessRepository The businesses, and the manager for the other tables.
   * @param _picturesService Keeps the files of the logos and photos.
   */
  constructor(
    @InjectRepository(BusinessEntity) private readonly _businessRepository: Repository<BusinessEntity>,
    private readonly _picturesService: PicturesService
  ) {}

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
      query.andWhere(
        `(b.name ILIKE :words OR b.description ILIKE :words OR b.address ILIKE :words OR (:slug <> '' AND strpos(b.slug, :slug) > 0)
          OR EXISTS (SELECT 1 FROM services s WHERE s.business_id = b.id AND s.is_active AND s.deleted_at IS NULL AND s.name ILIKE :words))`,
        { words: containing(search), slug: slugify(search) }
      )
    }
    const [businesses, total] = await query.orderBy('b.name', 'ASC').addOrderBy('b.id', 'ASC').offset((page - 1) * BUSINESSES_PER_PAGE).limit(BUSINESSES_PER_PAGE).getManyAndCount()
    return { businesses: businesses.map((business) => business.toSummary()), page, perPage: BUSINESSES_PER_PAGE, total }
  }

  /**
   * Reads the page of a business: its photos, its week, and the services that aren't hidden with who performs them.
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
      photos: await this._photosOf(manager, businessId),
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
   * Finds one of an owner's businesses, with its photos, and its staff in the order they were added: the owner first.
   *
   * @param ownerId The owner's id.
   * @param id The business's id.
   * @returns The business, or `null` if there is none, or it is someone else's.
   */
  async findByOwner(ownerId: number, id: number): Promise<BusinessWithStaff | null> {
    const business = await this._businessRepository.findOneBy({ id, ownerId })
    if (!business) return null
    const staff = await this._businessRepository.manager.find(StaffEntity, { where: { businessId: id }, relations: { user: true }, order: { id: 'ASC' } })
    return { ...business.to(), photos: await this._photosOf(this._businessRepository.manager, id), staff: staff.map((member) => member.to()) }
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

  //#region Pictures

  /**
   * Changes or removes the logo of one of an owner's businesses. The file of the previous one is deleted.
   *
   * @param ownerId The owner's id.
   * @param id The business's id.
   * @param change The new logo, as the form gave it, or `null` to have none.
   * @returns The business as it is now, or `null` if there is none, or it is someone else's.
   * @throws ApiException `PICTURE_INVALID` (400) if the form had no picture.
   */
  async setLogo(ownerId: number, id: number, change: { picture: UploadedPicture | undefined } | null): Promise<Business | null> {
    let previous: string | null = null
    const changed = await this._changePictures(ownerId, id, async (manager, business) => {
      previous = business.logoUrl
      business.logoUrl = change && (await this._picturesService.save(change.picture))
      return (await manager.save(business)).to()
    })
    await this._picturesService.discard(previous)
    return changed
  }

  /**
   * Adds a photo to one of an owner's businesses, after the others.
   *
   * @param ownerId The owner's id.
   * @param id The business's id.
   * @param picture The photo, as the form gave it.
   * @returns Every photo of the business, in order, or `null` if there is no such business, or it is someone else's.
   * @throws ApiException `PICTURE_INVALID` (400) if the form had no picture.
   * @throws ApiException `PHOTO_LIMIT_REACHED` (409) if it has {@link BUSINESS_MAX_PHOTOS}.
   */
  addPhoto(ownerId: number, id: number, picture: UploadedPicture | undefined): Promise<BusinessPhoto[] | null> {
    return this._changePictures(ownerId, id, async (manager) => {
      const photos = await manager.find(BusinessPhotoEntity, { where: { businessId: id }, order: { position: 'ASC' } })
      if (photos.length >= BUSINESS_MAX_PHOTOS) throw new ApiException('PHOTO_LIMIT_REACHED')
      await manager.save(manager.create(BusinessPhotoEntity, { businessId: id, url: await this._picturesService.save(picture), position: (photos.at(-1)?.position ?? 0) + 1 }))
      return this._photosOf(manager, id)
    })
  }

  /**
   * Puts the photos of one of an owner's businesses in another order.
   *
   * @param ownerId The owner's id.
   * @param id The business's id.
   * @param dto The ids of all its photos, in the new order, already validated by `orderPhotosSchema`.
   * @returns Every photo, in order, or `null` if there is no such business, or it is someone else's.
   * @throws ApiException `VALIDATION_FAILED` (400) if one is missing, there twice, or not the business's.
   */
  orderPhotos(ownerId: number, id: number, { photoIds }: OrderPhotosDto): Promise<BusinessPhoto[] | null> {
    return this._changePictures(ownerId, id, async (manager) => {
      const photos = await this._photosOf(manager, id)
      if (photoIds.length !== photos.length || !photos.every((photo) => photoIds.includes(photo.id))) throw new ApiException('VALIDATION_FAILED', 'Send the id of every photo of the business, once.')
      for (const [index, photoId] of photoIds.entries()) await manager.update(BusinessPhotoEntity, { id: photoId }, { position: index + 1 })
      return this._photosOf(manager, id)
    })
  }

  /**
   * Deletes a photo of one of an owner's businesses, with its file.
   *
   * @param ownerId The owner's id.
   * @param id The business's id.
   * @param photoId The photo's id.
   * @returns The photos left, in order, or `null` if there is no such business, or it is someone else's.
   * @throws ApiException `NOT_FOUND` (404) if the business has no such photo.
   */
  async removePhoto(ownerId: number, id: number, photoId: number): Promise<BusinessPhoto[] | null> {
    let removed: string | null = null
    const photos = await this._changePictures(ownerId, id, async (manager) => {
      const photo = await manager.findOneBy(BusinessPhotoEntity, { id: photoId, businessId: id })
      if (!photo) throw new ApiException('NOT_FOUND', 'This photo does not exist.')
      removed = photo.url
      await manager.delete(BusinessPhotoEntity, { id: photoId })
      return this._photosOf(manager, id)
    })
    await this._picturesService.discard(removed)
    return photos
  }

  //#endregion

  //#region Customers

  /**
   * Lists the customers of a business, by name: whoever booked there, with an account or not.
   * Those who deleted their account aren't in it.
   *
   * @param userId The signed-in user.
   * @param id The business's id.
   * @param dto The words to look for in the name or phone number, if any, and the page, already validated by
   * `listCustomersSchema`.
   * @returns That page, empty past the last one, or `null` if there is no such business, or the user isn't part of it.
   */
  async listCustomers(userId: number, id: number, { search, page }: ListCustomersDto): Promise<BusinessCustomerPage | null> {
    const { manager } = this._businessRepository
    if (!(await manager.existsBy(StaffEntity, { businessId: id, userId }))) return null

    const from = `FROM bookings b JOIN users u ON u.id = b.customer_id
      WHERE b.business_id = $1 AND (u.email IS NOT NULL OR u.is_active) AND ($2::text IS NULL OR u.first_name || ' ' || u.last_name ILIKE $2 OR u.phone ILIKE $2)`
    const filters = [id, search === undefined ? null : containing(search)]
    const [count] = await manager.query<{ total: number }[]>(`SELECT count(DISTINCT u.id)::int AS total ${from}`, filters)
    const customers = await manager.query<(Omit<BusinessCustomer, 'lastVisitAt'> & { lastVisitAt: Date | null })[]>(
      `SELECT u.id, u.first_name AS "firstName", u.last_name AS "lastName", u.phone,
        (count(*) FILTER (WHERE b.cancelled_at IS NULL))::int AS bookings,
        (count(*) FILTER (WHERE b.cancelled_at IS NULL AND b.came IS FALSE))::int AS "noShows",
        max(b.starts_at) FILTER (WHERE b.cancelled_at IS NULL AND b.came IS NOT FALSE AND (b.came OR b.ends_at <= now())) AS "lastVisitAt"
      ${from} GROUP BY u.id ORDER BY lower(u.first_name), lower(u.last_name), u.id LIMIT $3 OFFSET $4`,
      [...filters, CUSTOMERS_PER_PAGE, (page - 1) * CUSTOMERS_PER_PAGE]
    )
    return { customers: customers.map((customer) => ({ ...customer, lastVisitAt: customer.lastVisitAt?.toISOString() ?? null })), page, perPage: CUSTOMERS_PER_PAGE, total: count!.total }
  }

  //#endregion

  //#region Helpers

  /**
   * Changes the pictures of one of an owner's businesses, one change at a time.
   *
   * @template T What the change gives.
   * @param ownerId The owner's id.
   * @param id The business's id.
   * @param change Makes the change, given the transaction and the business.
   * @returns What the change gives, or `null` if there is no such business, or it is someone else's.
   */
  private _changePictures<T>(ownerId: number, id: number, change: (manager: EntityManager, business: BusinessEntity) => Promise<T>): Promise<T | null> {
    return this._businessRepository.manager.transaction(async (manager) => {
      const business = await manager.findOne(BusinessEntity, { where: { id, ownerId }, lock: { mode: 'for_no_key_update' } })
      return business && change(manager, business)
    })
  }

  /**
   * The photos of a business.
   *
   * @param manager The transaction, or the default manager.
   * @param businessId The business's id.
   * @returns The photos, in the order the owner chose.
   */
  private async _photosOf(manager: EntityManager, businessId: number): Promise<BusinessPhoto[]> {
    const photos = await manager.find(BusinessPhotoEntity, { where: { businessId }, order: { position: 'ASC', id: 'ASC' } })
    return photos.map((photo) => photo.to())
  }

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
