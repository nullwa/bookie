import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { InjectRepository } from '@nestjs/typeorm'
import { IsNull, LessThan, MoreThan, Not, Or, Repository } from 'typeorm'
import type { EntityManager } from 'typeorm'

import { BUSINESSES_PER_PAGE, BUSINESS_DELETION_NOTICES, BUSINESS_MAX_PHOTOS, BUSINESS_PAUSE_MAX, CUSTOMERS_PER_PAGE, PLAN_MAX_BUSINESSES, RESERVED_SLUGS, businessDeletionMail, slugify } from '@bookie/kit'
import type { Business, BusinessCustomer, BusinessCustomerPage, BusinessPage, BusinessPhoto, BusinessProfile, BusinessWithBookings, BusinessWithStaff, CreateBusinessDto, FindBusinessesDto, ListCustomersDto, OrderPhotosDto, UpdateBusinessDto, UploadedPicture } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { bookingsToCome, lockTeam } from '@/common/utils/calendar.util'
import { containing } from '@/common/utils/search.util'
import type { Env } from '@/config/env.config'
import { AvailabilityEntity } from '@/modules/availability/entities/availability.entity'
import { BookingEntity } from '@/modules/bookings/entities/booking.entity'
import { BlockedCustomerEntity } from '@/modules/businesses/entities/blocked-customer.entity'
import { BusinessPhotoEntity } from '@/modules/businesses/entities/business-photo.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { MailService } from '@/modules/mail/mail.service'
import { PicturesService } from '@/modules/pictures/pictures.service'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'
import { UsersService } from '@/modules/users/users.service'

/**
 * Reads and writes businesses (`businesses`), within the limit of their owner's plan.
 * Every method returns plain {@link Business} objects, never entities.
 */
@Injectable()
export class BusinessesService {
  /**
   * Logs the emails that couldn't be sent.
   */
  private readonly _logger = new Logger(BusinessesService.name)

  /**
   * Gets what the service needs from Nest.
   *
   * @param _businessRepository The businesses, and the manager for the other tables.
   * @param _picturesService Keeps the files of the logos and photos.
   * @param _usersService Deletes a business with the accounts of its staff.
   * @param _mailService Emails the owners.
   * @param _configService The configuration, for the links in the emails.
   */
  constructor(
    @InjectRepository(BusinessEntity) private readonly _businessRepository: Repository<BusinessEntity>,
    private readonly _picturesService: PicturesService,
    private readonly _usersService: UsersService,
    private readonly _mailService: MailService,
    private readonly _configService: ConfigService<Env, true>
  ) {}

  //#region Browsing

  /**
   * Finds the businesses anyone can book, by name: those with a service that isn't hidden, but the paused ones.
   *
   * @param dto The words to look for, if any, and the page, already validated by `findBusinessesSchema`.
   * @returns That page, empty past the last one. The words are looked for as they are, in any case, in the name, the
   * description, the address and the services' names; without their accents, in the slug.
   */
  async find({ search, page }: FindBusinessesDto): Promise<BusinessPage> {
    const query = this._businessRepository.createQueryBuilder('b').where('b.paused_at IS NULL AND EXISTS (SELECT 1 FROM services s WHERE s.business_id = b.id AND s.is_active AND s.deleted_at IS NULL)')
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
   * Reads the page of a business: its photos, its rules, its week, and the services that aren't hidden with who performs them.
   *
   * @param slug The business's slug.
   * @returns The page, or `null` if there is no such business, or it is paused. Deactivated people aren't in it.
   */
  async findProfile(slug: string): Promise<BusinessProfile | null> {
    const business = await this._businessRepository.findOneBy({ slug, pausedAt: IsNull() })
    if (!business) return null
    const { manager } = this._businessRepository
    const { id: businessId, currency } = business
    const [hours, services] = await Promise.all([
      manager.find(AvailabilityEntity, { where: { type: 'hours', businessId }, order: { weekday: 'ASC', opensAt: 'ASC' } }),
      manager.find(ServiceEntity, { where: { businessId, isActive: true }, relations: { staff: { user: true }, resourceType: true }, order: { name: 'ASC', id: 'ASC', staff: { id: 'ASC' } } }),
    ])
    return {
      ...business.toSummary(),
      ...business.rules(),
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

  //#region Pausing

  /**
   * Pauses one of an owner's businesses: clients don't find it anymore and can't book. Its bookings to come stay.
   * Left paused for {@link BUSINESS_PAUSE_MAX}, it is deleted. Pausing twice is fine: the first date is kept.
   *
   * @param ownerId The owner's id.
   * @param id The business's id.
   * @returns The business and its bookings to come, or `null` if there is none, or it is someone else's.
   */
  async pause(ownerId: number, id: number): Promise<BusinessWithBookings | null> {
    const business = await this._setPaused(ownerId, id, true)
    return business && { ...business, bookings: (await bookingsToCome(this._businessRepository.manager, { businessId: id })).map((booking) => booking.to()) }
  }

  /**
   * Opens a paused business again. Fine if it isn't paused.
   *
   * @param ownerId The owner's id.
   * @param id The business's id.
   * @returns The business, or `null` if there is none, or it is someone else's.
   */
  resume(ownerId: number, id: number): Promise<Business | null> {
    return this._setPaused(ownerId, id, false)
  }

  /**
   * Emails the owners whose paused business will be deleted, {@link BUSINESS_DELETION_NOTICES} before.
   * An email that couldn't be sent is tried again the next time. Run every hour by `BusinessesTasks`.
   */
  async warnOwners(): Promise<void> {
    const paused = await this._businessRepository.find({ where: { pausedAt: Not(IsNull()), owner: { isActive: true } }, relations: { owner: true }, order: { id: 'ASC' } })
    for (const { id, name, timezone, pausedAt, deletionEmailSentAt, owner } of paused) {
      const deletesAt = pausedAt!.getTime() + BUSINESS_PAUSE_MAX * 1000
      const noticeAt = BUSINESS_DELETION_NOTICES.map((notice) => deletesAt - notice * 1000).findLast((time) => time <= Date.now())
      if (!noticeAt || !owner.email) continue
      // Claimed first, so several instances don't send it twice.
      const { affected } = await this._businessRepository.update({ id, pausedAt: Not(IsNull()), deletionEmailSentAt: Or(IsNull(), LessThan(new Date(noticeAt))) }, { deletionEmailSentAt: new Date() })
      if (!affected) continue
      try {
        const link = this._configService.get('MAIL_FRONTEND_URL', { infer: true })
        const date = new Date(Math.max(deletesAt, Date.now() + LAST_NOTICE)).toISOString()
        await this._mailService.send(businessDeletionMail({ email: owner.email, firstName: owner.firstName }, { name, timezone, deletesAt: date }, { link, supportEmail: this._configService.get('MAIL_SUPPORT_EMAIL', { infer: true }) }))
      } catch (error) {
        await this._businessRepository.update({ id }, { deletionEmailSentAt })
        this._logger.error(`Couldn't warn the owner of business ${id} that it will be deleted`, error instanceof Error ? error.stack : error)
      }
    }
  }

  /**
   * Deletes the businesses paused for {@link BUSINESS_PAUSE_MAX}, with the accounts of their staff; past bookings are
   * kept. Not one with bookings to come, which waits for the last to be over, nor one whose owner wasn't
   * warned at least a day before, or can't sign in to resume it. Run every hour by `BusinessesTasks`.
   *
   * @returns How many were deleted.
   */
  async deletePaused(): Promise<number> {
    const due = () => ({ pausedAt: LessThan(new Date(Date.now() - BUSINESS_PAUSE_MAX * 1000)), deletionEmailSentAt: LessThan(new Date(Date.now() - LAST_NOTICE)) })
    let deleted = 0
    for (const { id } of await this._businessRepository.find({ select: { id: true }, where: { ...due(), owner: { isActive: true } }, order: { id: 'ASC' } })) {
      try {
        deleted += await this._businessRepository.manager.transaction(async (manager) => {
          await lockTeam(manager, id)
          // Read again: it may have been resumed, or booked, since.
          if (!(await manager.findOne(BusinessEntity, { where: { id, ...due() }, lock: { mode: 'pessimistic_write' } }))) return 0
          if (await manager.existsBy(BookingEntity, { businessId: id, cancelledAt: IsNull(), endsAt: MoreThan(new Date()) })) return 0
          await this._usersService.eraseBusiness(manager, id)
          return 1
        })
      } catch (error) {
        this._logger.error(`Couldn't delete the paused business ${id}`, error instanceof Error ? error.stack : error)
      }
    }
    return deleted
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

    const words = search === undefined ? null : containing(search)
    const [count] = await manager.query<{ total: number }[]>(`SELECT count(DISTINCT u.id)::int AS total ${CUSTOMERS_SQL}`, [id, words, null])
    return { customers: await this._findCustomers(id, { words, offset: (page - 1) * CUSTOMERS_PER_PAGE }), page, perPage: CUSTOMERS_PER_PAGE, total: count!.total }
  }

  /**
   * Blocks a customer of a business, or unblocks them. Blocked, they can't book or move there themselves; the
   * business still can for them, and what they booked stays. Doing it twice is fine.
   *
   * @param userId The signed-in user, its owner or one of its managers.
   * @param id The business's id.
   * @param customerId The customer's id.
   * @param isBlocked `true` to block them, `false` to unblock them.
   * @returns The customer as they are now, or `null` if there is no such business, or the user isn't part of it.
   * @throws ApiException `NOT_FOUND` (404) if they never booked there, or deleted their account.
   */
  async setCustomerBlocked(userId: number, id: number, customerId: number, isBlocked: boolean): Promise<BusinessCustomer | null> {
    const { manager } = this._businessRepository
    if (!(await manager.existsBy(StaffEntity, { businessId: id, userId }))) return null
    if (!(await this._findCustomers(id, { customerId })).length) throw new ApiException('NOT_FOUND', 'This customer does not exist.')
    if (isBlocked) await manager.createQueryBuilder().insert().into(BlockedCustomerEntity).values({ businessId: id, customerId }).orIgnore().execute()
    else await manager.delete(BlockedCustomerEntity, { businessId: id, customerId })
    const [customer] = await this._findCustomers(id, { customerId })
    if (!customer) throw new ApiException('NOT_FOUND', 'This customer does not exist.')
    return customer
  }

  //#endregion

  //#region Helpers

  /**
   * Pauses a business or opens it again.
   *
   * @param ownerId The owner's id.
   * @param id The business's id.
   * @param isPaused `true` to pause it, `false` to open it.
   * @returns The business as it is now, or `null` if there is none, or it is someone else's.
   */
  private _setPaused(ownerId: number, id: number, isPaused: boolean): Promise<Business | null> {
    return this._businessRepository.manager.transaction(async (manager) => {
      const business = await manager.findOne(BusinessEntity, { where: { id, ownerId }, lock: { mode: 'pessimistic_write' } })
      if (!business) return null
      if (Boolean(business.pausedAt) !== isPaused) await manager.save(Object.assign(business, { pausedAt: isPaused ? new Date() : null, deletionEmailSentAt: null }))
      return business.to()
    })
  }

  /**
   * The customers of a business, by name: a page of them, or one.
   *
   * @param businessId The business's id.
   * @param options `words`: a pattern their name or phone number must match; `customerId`: the only one to find;
   * `offset`: how many to skip.
   * @returns The customers.
   */
  private async _findCustomers(businessId: number, { words = null, customerId = null, offset = 0 }: { words?: string | null; customerId?: number | null; offset?: number }): Promise<BusinessCustomer[]> {
    const customers = await this._businessRepository.manager.query<(Omit<BusinessCustomer, 'lastVisitAt'> & { lastVisitAt: Date | null })[]>(
      `SELECT u.id, u.first_name AS "firstName", u.last_name AS "lastName", u.phone,
        (count(*) FILTER (WHERE b.cancelled_at IS NULL))::int AS bookings,
        (count(*) FILTER (WHERE b.cancelled_at IS NULL AND b.came IS FALSE))::int AS "noShows",
        max(b.starts_at) FILTER (WHERE b.cancelled_at IS NULL AND b.came IS NOT FALSE AND (b.came OR b.ends_at <= now())) AS "lastVisitAt",
        EXISTS (SELECT 1 FROM blocked_customers x WHERE x.business_id = $1 AND x.customer_id = u.id) AS "isBlocked"
      ${CUSTOMERS_SQL} GROUP BY u.id ORDER BY lower(u.first_name), lower(u.last_name), u.id LIMIT $4 OFFSET $5`,
      [businessId, words, customerId, CUSTOMERS_PER_PAGE, offset]
    )
    return customers.map((customer) => ({ ...customer, lastVisitAt: customer.lastVisitAt?.toISOString() ?? null }))
  }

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

//#region Helpers

/**
 * How long before it is deleted the owner of a paused business is warned for the last time, in milliseconds.
 */
const LAST_NOTICE = Math.min(...BUSINESS_DELETION_NOTICES) * 1000

/**
 * The customers of the business `$1` (`u`) and their bookings there (`b`), without deleted accounts.
 * Only those whose name or phone number matches `$2`, and the one with the id `$3`, unless `null`.
 */
const CUSTOMERS_SQL = `FROM bookings b JOIN users u ON u.id = b.customer_id
  WHERE b.business_id = $1 AND (u.email IS NOT NULL OR u.is_active)
    AND ($2::text IS NULL OR u.first_name || ' ' || u.last_name ILIKE $2 OR u.phone ILIKE $2)
    AND ($3::int IS NULL OR u.id = $3)`

//#endregion
