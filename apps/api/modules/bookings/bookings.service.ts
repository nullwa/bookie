import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { InjectRepository } from '@nestjs/typeorm'
import { In, IsNull, LessThanOrEqual, MoreThan, Not, Repository } from 'typeorm'
import type { EntityManager, FindOptionsWhere } from 'typeorm'

import { BOOKING_CONFIRMATION_DELAY, bookingMail, isStaffEmail, zonedDate } from '@bookie/kit'
import type { AuthUser, Booking, BookingMailKind, CreateBookingDto, UpdateBookingDto } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import type { Env } from '@/config/env.config'
import { AvailabilityService } from '@/modules/availability/availability.service'
import { BookingEntity } from '@/modules/bookings/entities/booking.entity'
import { MailService } from '@/modules/mail/mail.service'
import type { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffService } from '@/modules/staff/staff.service'
import { UserEntity } from '@/modules/users/entities/user.entity'
import { UsersService } from '@/modules/users/users.service'

/**
 * The bookings customers make, or businesses make for them (`bookings`).
 * A booking takes one of the times {@link AvailabilityService#slotsOf} gives. Its customer and anyone of
 * its business can see, move and cancel it; to anyone else it answers `NOT_FOUND`.
 * The customer is emailed about it, if they have an account; the business never is.
 */
@Injectable()
export class BookingsService {
  private readonly _logger = new Logger(BookingsService.name)

  constructor(
    @InjectRepository(BookingEntity) private readonly _bookingRepository: Repository<BookingEntity>,
    private readonly _availabilityService: AvailabilityService,
    private readonly _staffService: StaffService,
    private readonly _usersService: UsersService,
    private readonly _mailService: MailService,
    private readonly _configService: ConfigService<Env, true>
  ) {}

  //#region Bookings

  /**
   * Books a service, for the user or for a customer of the business.
   * One the business makes is confirmed at once; any other confirms itself later (see `confirmationOf`),
   * and needs the user's phone number, so the business can reach them.
   *
   * @param me The signed-in user, of any role.
   * @param dto The booking, already validated by `createBookingSchema`.
   * @returns The booking.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, it is hidden and the user isn't
   * part of its business, or `staffId` doesn't perform it.
   * @throws ApiException `FORBIDDEN` (403) with a `customer`, if the user isn't part of the business.
   * @throws ApiException `PHONE_REQUIRED` (409) if the user has no phone number and isn't part of the business.
   * @throws ApiException `SLOT_TAKEN` (409) if nobody can perform it then.
   */
  async create(me: AuthUser, { serviceId, startsAt, staffId, customer }: CreateBookingDto): Promise<Booking> {
    const service = await this._availabilityService.findService(me, serviceId, staffId)
    const { businessId } = service
    const isMember = Boolean(await this._staffService.findBusinessOrNull(me, businessId))
    if (customer && !isMember) throw new ApiException('FORBIDDEN', 'Only the people of the business can book for a customer.')
    if (!isMember && !(await this._usersService.findById(me.id))?.phone) throw new ApiException('PHONE_REQUIRED')

    const { id } = await this._bookingRepository.manager.transaction(async (manager) => {
      const slot = await this._takeSlot(manager, service, new Date(startsAt), staffId)
      const customerId = customer ? await this._usersService.findOrCreateCustomer(manager, customer) : me.id
      return manager.save(manager.create(BookingEntity, { businessId, serviceId, customerId, ...slot, confirmsAt: confirmationOf(slot.startsAt, isMember) }))
    })
    const booking = await this._read(id)
    if (booking.status === 'pending') void this._email('received', booking)
    return booking
  }

  /**
   * Lists the user's own bookings, in every business, or those of a business they are part of.
   *
   * @param me The signed-in user.
   * @param businessId The business's id, or nothing for the user's own bookings.
   * @returns The bookings, by date, past and cancelled ones included.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or the user isn't part of it.
   */
  async list(me: AuthUser, businessId?: number): Promise<Booking[]> {
    if (businessId !== undefined) await this._staffService.findBusiness(me, businessId)
    return this._readAll(businessId === undefined ? { customerId: me.id } : { businessId })
  }

  /**
   * Moves a booking to another time or another person: only the fields given.
   * Moved by its customer, it waits for the business again; by the business, it is confirmed, and its
   * customer emailed.
   *
   * @param me The signed-in user, its customer or someone of its business.
   * @param id The booking's id.
   * @param dto The changes, already validated by `updateBookingSchema`.
   * @returns The booking as it is now.
   * @throws ApiException `NOT_FOUND` (404) if there is no such booking for the user, or the person
   * doesn't perform the service.
   * @throws ApiException `CONFLICT` (409) if it is cancelled or has started.
   * @throws ApiException `SLOT_TAKEN` (409) if the person isn't free then.
   */
  async update(me: AuthUser, id: number, { startsAt, staffId }: UpdateBookingDto): Promise<Booking> {
    const isMember = await this._findAsMember(me, id)
    let isNews = false
    await this._change(id, async (manager, booking) => {
      if (startsAt === undefined && staffId === undefined) return
      const service = await this._availabilityService.findService(me, booking.serviceId, staffId ?? booking.staffId)
      const slot = await this._takeSlot(manager, service, startsAt === undefined ? booking.startsAt : new Date(startsAt), staffId ?? booking.staffId, id)
      isNews = booking.customerId !== me.id
      // The email about the change also says it's confirmed; a placeholder gets none.
      const isTold = isNews && (await manager.existsBy(UserEntity, { id: booking.customerId, email: Not(IsNull()) }))
      Object.assign(booking, slot, { confirmsAt: confirmationOf(slot.startsAt, isMember), confirmationEmailSentAt: isTold ? new Date() : null })
    })
    const booking = await this._read(id)
    if (isNews) void this._email('moved', booking)
    return booking
  }

  /**
   * Confirms a booking without waiting. Confirming twice is fine.
   *
   * @param me The signed-in user, someone of its business.
   * @param id The booking's id.
   * @returns The booking, confirmed.
   * @throws ApiException `NOT_FOUND` (404) if there is no such booking for the user.
   * @throws ApiException `FORBIDDEN` (403) for its customer.
   * @throws ApiException `CONFLICT` (409) if it is cancelled or has started.
   */
  async confirm(me: AuthUser, id: number): Promise<Booking> {
    if (!(await this._findAsMember(me, id))) throw new ApiException('FORBIDDEN', 'Only the business can confirm a booking.')
    await this._change(id, (_, booking) => {
      if (booking.status() === 'pending') booking.confirmsAt = new Date()
    })
    return this._read(id)
  }

  /**
   * Cancels a booking, which frees its time. It stays in the lists. Its customer is emailed if the
   * business does it.
   *
   * @param me The signed-in user, its customer or someone of its business.
   * @param id The booking's id.
   * @returns The booking, cancelled.
   * @throws ApiException `NOT_FOUND` (404) if there is no such booking for the user.
   * @throws ApiException `CONFLICT` (409) if it is already cancelled or has started.
   */
  async cancel(me: AuthUser, id: number): Promise<Booking> {
    await this._findAsMember(me, id)
    await this._change(id, (_, booking) => {
      booking.cancelledAt = new Date()
    })
    const booking = await this._read(id)
    if (booking.customer.id !== me.id) void this._email('cancelled', booking)
    return booking
  }

  //#endregion

  //#region Emails

  /**
   * Emails the customers whose booking to come is confirmed and who weren't told yet.
   * However it was confirmed: by itself, by the business, or made by it. Also those of a placeholder
   * someone took over. Run every minute by `BookingsTasks`.
   */
  async sendConfirmations(): Promise<void> {
    const due = () => ({ confirmationEmailSentAt: IsNull(), cancelledAt: IsNull(), confirmsAt: LessThanOrEqual(new Date()), startsAt: MoreThan(new Date()) })
    const bookings = await this._bookingRepository.find({ select: { id: true }, where: { ...due(), customer: { email: Not(IsNull()) } }, order: { id: 'ASC' } })
    for (const { id } of bookings) {
      // Claimed one by one, so several instances don't send it twice.
      const { affected } = await this._bookingRepository.update({ id, ...due() }, { confirmationEmailSentAt: new Date() })
      const [booking] = affected ? await this._readAll({ id }) : []
      if (booking) await this._email('confirmed', booking)
    }
  }

  /**
   * Emails a customer about their booking, in the background: it never throws, a failure is logged.
   * Nothing is sent to a placeholder, a deactivated account, or a staff account, whose address has no inbox.
   *
   * @param kind What happened.
   * @param booking The booking, as it is now.
   */
  private async _email(kind: BookingMailKind, booking: Booking): Promise<void> {
    try {
      const user = await this._usersService.findById(booking.customer.id)
      if (!user?.isActive || isStaffEmail(user.email)) return
      const link = this._configService.get('MAIL_FRONTEND_URL', { infer: true })
      await this._mailService.send(bookingMail(user, kind, booking, { link, supportEmail: this._configService.get('MAIL_SUPPORT_EMAIL', { infer: true }) }))
    } catch (error) {
      this._logger.error(`Couldn't email the customer of booking ${booking.id} (${kind})`, error instanceof Error ? error.stack : error)
    }
  }

  //#endregion

  //#region Helpers

  /**
   * Takes a time for a service: checks that someone is free then, and keeps others from booking them
   * until the transaction ends.
   *
   * @param manager The transaction.
   * @param service The service, from {@link AvailabilityService#findService}.
   * @param start When it starts.
   * @param staffId Who performs it; the first one free unless given.
   * @param exceptBookingId The booking being moved, whose own time counts as free.
   * @returns Who performs it, and when.
   * @throws ApiException `SLOT_TAKEN` (409) if nobody can.
   */
  private async _takeSlot(manager: EntityManager, service: ServiceEntity, start: Date, staffId?: number, exceptBookingId?: number): Promise<Pick<BookingEntity, 'staffId' | 'startsAt' | 'endsAt'>> {
    // Their accounts are locked, not their places: an owner has one in each business, but one calendar.
    const userIds = service.staff.filter(({ id }) => staffId === undefined || id === staffId).map(({ userId }) => userId)
    await manager.find(UserEntity, { select: { id: true }, where: { id: In(userIds) }, order: { id: 'ASC' }, lock: { mode: 'for_no_key_update' } })

    const slots = await this._availabilityService.slotsOf(service, zonedDate(start, service.business.timezone), { staffId, exceptBookingId, manager })
    const slot = slots.find(({ startsAt }) => Date.parse(startsAt) === start.getTime())
    if (!slot) throw new ApiException('SLOT_TAKEN')
    return { staffId: slot.staffIds[0]!, startsAt: start, endsAt: new Date(slot.endsAt) }
  }

  /**
   * Checks that a booking is the user's, or their business's.
   * Any other answers exactly as an id no booking has, so ids tell nothing.
   *
   * @param me The signed-in user.
   * @param id The booking's id.
   * @returns `true` for someone of its business, `false` for its customer.
   * @throws ApiException `NOT_FOUND` (404) for anyone else, or if there is no such booking.
   */
  private async _findAsMember(me: AuthUser, id: number): Promise<boolean> {
    const booking = await this._bookingRepository.findOneBy({ id })
    const isMember = Boolean(booking && (await this._staffService.findBusinessOrNull(me, booking.businessId)))
    if (!isMember && booking?.customerId !== me.id) throw new ApiException('NOT_FOUND', 'This booking does not exist.')
    return isMember
  }

  /**
   * Changes a booking to come, in one transaction. It is locked, so two changes don't mix.
   *
   * @param id The booking's id.
   * @param change Changes it, given the transaction and the booking.
   * @throws ApiException `NOT_FOUND` (404) if it was deleted in the meantime.
   * @throws ApiException `CONFLICT` (409) if it is cancelled or has started.
   */
  private async _change(id: number, change: (manager: EntityManager, booking: BookingEntity) => Promise<void> | void): Promise<void> {
    await this._bookingRepository.manager.transaction(async (manager) => {
      const booking = await manager.findOne(BookingEntity, { where: { id }, lock: { mode: 'pessimistic_write' } })
      if (!booking) throw new ApiException('NOT_FOUND', 'This booking does not exist.')
      if (booking.cancelledAt) throw new ApiException('CONFLICT', 'This booking is cancelled.')
      if (booking.startsAt.getTime() <= Date.now()) throw new ApiException('CONFLICT', 'This booking has already started.')
      await change(manager, booking)
      await manager.save(booking)
    })
  }

  /**
   * A booking as the API sends it.
   *
   * @param id The booking's id.
   * @returns The booking.
   * @throws ApiException `NOT_FOUND` (404) if it was deleted in the meantime.
   */
  private async _read(id: number): Promise<Booking> {
    const [booking] = await this._readAll({ id })
    if (!booking) throw new ApiException('NOT_FOUND', 'This booking does not exist.')
    return booking
  }

  /**
   * Some bookings as the API sends them.
   *
   * @param where Which ones.
   * @returns The bookings, by date.
   */
  private async _readAll(where: FindOptionsWhere<BookingEntity>): Promise<Booking[]> {
    const bookings = await this._bookingRepository.find({ where, relations: { business: true, service: true, staff: { user: true }, customer: true }, order: { startsAt: 'ASC', id: 'ASC' } })
    return bookings.map((booking) => booking.to())
  }

  //#endregion
}

//#region Helpers

/**
 * When a booking made or moved now is confirmed.
 *
 * @param startsAt When it starts.
 * @param byBusiness `true` if the business makes it, which confirms it; `false` if its customer does.
 * @returns Now for the business; else in {@link BOOKING_CONFIRMATION_DELAY}, or at its start if sooner.
 */
function confirmationOf(startsAt: Date, byBusiness: boolean): Date {
  return byBusiness ? new Date() : new Date(Math.min(Date.now() + BOOKING_CONFIRMATION_DELAY * 1000, startsAt.getTime()))
}

//#endregion
