import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { InjectRepository } from '@nestjs/typeorm'
import { Between, In, IsNull, LessThan, MoreThan, Not, Raw, Repository } from 'typeorm'
import type { EntityManager, FindOptionsWhere } from 'typeorm'

import { BOOKINGS_PER_PAGE, BOOKING_CANCEL_GRACE, BOOKING_CHANGE_NOTICE, BOOKING_REMINDER_INTERVAL, BOOKING_REMINDER_NOTICE, BOOKING_SOON_REMINDER_INTERVAL, bookingMail, bookingsToConfirmMail, formatDuration, isStaffEmail } from '@bookie/kit'
import type { AuthUser, Booking, BookingMailKind, BookingPage, CancelBookingDto, CreateBookingDto, ListBookingsDto, SetAttendanceDto, UpdateBookingDto } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { Calendar, applyMoves, lockTeam } from '@/common/utils/calendar.util'
import type { Env } from '@/config/env.config'
import { AvailabilityService } from '@/modules/availability/availability.service'
import { BOOKING_STATUS_SQL, BookingEntity } from '@/modules/bookings/entities/booking.entity'
import { BlockedCustomerEntity } from '@/modules/businesses/entities/blocked-customer.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { MailService } from '@/modules/mail/mail.service'
import type { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffService } from '@/modules/staff/staff.service'
import { UserEntity } from '@/modules/users/entities/user.entity'
import { UsersService } from '@/modules/users/users.service'

/**
 * The bookings customers make, or businesses make for them (`bookings`).
 * A booking takes one of the times {@link AvailabilityService#find} gives, with someone or
 * with nobody yet: someone of the business then takes it, or is given it. Its customer and anyone of
 * its business can see, move and cancel it; to anyone else it answers `NOT_FOUND`.
 * The customer is emailed about it, if they have an account; the business only to remind it of those it hasn't confirmed.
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
   * One the business makes is confirmed at once; any other waits for the business to confirm it, unless it confirms them
   * automatically, and needs the user's phone number, so the business can reach them.
   * Without `staffId` it waits for someone to take it, unless only one person performs the service, or it starts too
   * soon to wait ({@link BookingsService#assignUntaken}).
   * It keeps the service's price, and the business's notice to move or cancel, of that moment.
   *
   * The business chooses any time from now on, open or not, when someone is free. Anyone else chooses one of the times
   * offered, as far ahead and with as many bookings to come as the business allows, unless it blocked them.
   *
   * @param me The signed-in user, of any role.
   * @param dto The booking, already validated by `createBookingSchema`.
   * @returns The booking.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, it is hidden and the user isn't
   * part of its business, or `staffId` doesn't perform it.
   * @throws ApiException `VALIDATION_FAILED` (400) for `guests` when the service takes no resource, or a time that has
   * passed or is too far ahead.
   * @throws ApiException `FORBIDDEN` (403) with a `customer`, if the user isn't part of the business.
   * @throws ApiException `CUSTOMER_BLOCKED` (403) if the business blocked the user.
   * @throws ApiException `PHONE_REQUIRED` (409) if the user has no phone number and isn't part of the business.
   * @throws ApiException `BOOKING_LIMIT_REACHED` (409) if they have as many bookings to come there as they can.
   * @throws ApiException `SLOT_TAKEN` (409) if nobody can perform it then, or no resource that is big enough is free.
   */
  async create(me: AuthUser, { serviceId, startsAt, staffId, guests, customer, note }: CreateBookingDto): Promise<Booking> {
    const service = await this._availabilityService.findService(me, serviceId, staffId)
    if (guests !== undefined && service.resourceTypeId === null) throw new ApiException('VALIDATION_FAILED', 'This service is not booked for a number of guests.')
    const { businessId, business } = service
    const isMember = Boolean(await this._staffService.findBusinessOrNull(me, businessId))
    if (customer && !isMember) throw new ApiException('FORBIDDEN', 'Only the people of the business can book for a customer.')
    if (!isMember) await this._assertNotBlocked(me, businessId)
    if (!isMember && !(await this._usersService.findById(me.id))?.phone) throw new ApiException('PHONE_REQUIRED')
    assertBookable(new Date(startsAt), business, isMember)

    const { id } = await this._bookingRepository.manager.transaction(async (manager) => {
      const slot = await this._availabilityService.take(manager, service, new Date(startsAt), { staffId, guests, isAnyTime: isMember })
      // The calendar is locked: bookings the customer asks for all at once are counted one by one.
      if (!isMember && (await manager.countBy(BookingEntity, { businessId, customerId: me.id, cancelledAt: IsNull(), startsAt: MoreThan(new Date()) })) >= business.maxUpcoming) throw new ApiException('BOOKING_LIMIT_REACHED')
      const customerId = customer ? await this._usersService.findOrCreateCustomer(manager, customer) : me.id
      return manager.save(manager.create(BookingEntity, { businessId, serviceId, customerId, ...slot, guests: service.resourceTypeId === null ? null : (guests ?? 1), price: service.price, currency: business.currency, note: note ?? null, changeNotice: business.changeNotice, isAssigned: isChosen(service, staffId) || isSoon(slot.startsAt), ...confirmationOf(slot.startsAt, isMember || business.autoConfirm), unconfirmedEmailSentAt: isSoon(slot.startsAt) ? new Date() : null }))
    })
    const booking = await this._read(id)
    if (booking.status === 'pending') void this._email('received', booking)
    return booking
  }

  /**
   * Lists the user's own bookings, in every business, or those of a business they are part of.
   *
   * @param me The signed-in user.
   * @param dto The business, or nothing for the user's own bookings, and which ones, already validated by
   * `listBookingsSchema`. The dates are those where each booking's business is.
   * @returns That page of the bookings, by date, empty past the last one. Past and cancelled ones included, unless filtered.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or the user isn't part of it.
   */
  async list(me: AuthUser, { businessId, customerId, status, from, to, order, page }: ListBookingsDto): Promise<BookingPage> {
    if (businessId !== undefined) await this._staffService.findBusiness(me, businessId)
    // Deleted businesses too: a customer keeps their past bookings there.
    const query = this._bookingRepository.createQueryBuilder('b').withDeleted().innerJoin('businesses', 'o', 'o.id = b.business_id')
    if (businessId === undefined) query.where('b.customer_id = :id', { id: me.id })
    else query.where('b.business_id = :businessId', { businessId })
    if (customerId !== undefined) query.andWhere('b.customer_id = :customerId', { customerId })
    if (status) query.andWhere(`${BOOKING_STATUS_SQL} IN (:...status)`, { status })
    if (from) query.andWhere('CAST(b.starts_at AT TIME ZONE o.timezone AS date) >= :from', { from })
    if (to) query.andWhere('CAST(b.starts_at AT TIME ZONE o.timezone AS date) <= :to', { to })

    const total = await query.getCount()
    const direction = order === 'asc' ? 'ASC' : 'DESC'
    const rows = await query.select('b.id', 'id').orderBy('b.starts_at', direction).addOrderBy('b.id', direction).offset((page - 1) * BOOKINGS_PER_PAGE).limit(BOOKINGS_PER_PAGE).getRawMany<{ id: number }>()
    const bookings = await this._readAll({ id: In(rows.map(({ id }) => id)) })
    return { bookings: order === 'asc' ? bookings : bookings.reverse(), page, perPage: BOOKINGS_PER_PAGE, total }
  }

  /**
   * Moves a booking to another time or another person: only the fields given.
   * Also how someone of the business takes a booking that waits for anyone, or gives it to someone.
   * Changed by its customer, it waits for the business again, unless it confirms automatically; by the business, it is confirmed, and its
   * customer emailed if the time, the guests or the person they had changed. For another time or number of guests, a
   * resource is chosen again, unless the business names one. The price stays the one it was booked at.
   *
   * Once the notice it was booked with has passed, or if the business blocked the customer, only the business can change it. The new time follows
   * the rules of a new booking ({@link BookingsService#create}).
   *
   * @param me The signed-in user, its customer or someone of its business.
   * @param id The booking's id.
   * @param dto The changes, already validated by `updateBookingSchema`.
   * @returns The booking as it is now.
   * @throws ApiException `NOT_FOUND` (404) if there is no such booking for the user, or the person
   * doesn't perform the service.
   * @throws ApiException `VALIDATION_FAILED` (400) for guests or a resource when the service takes none, or a
   * new time that has passed or is too far ahead.
   * @throws ApiException `FORBIDDEN` (403) for its customer choosing a resource.
   * @throws ApiException `CUSTOMER_BLOCKED` (403) for a customer the business blocked.
   * @throws ApiException `CONFLICT` (409) if it is cancelled or has started, or for its customer, too late.
   * @throws ApiException `SLOT_TAKEN` (409) if the person or a resource isn't free then.
   */
  async update(me: AuthUser, id: number, { startsAt, staffId, guests, resourceId }: UpdateBookingDto): Promise<Booking> {
    const { businessId, isMember } = await this._findBooking(me, id)
    if (resourceId !== undefined && !isMember) throw new ApiException('FORBIDDEN', 'Only the business can choose the resource.')
    if (!isMember) await this._assertNotBlocked(me, businessId)
    let isNews = false
    await this._change(id, async (manager, booking) => {
      assertToCome(booking)
      if ([startsAt, staffId, guests, resourceId].every((field) => field === undefined)) return
      const start = startsAt === undefined ? booking.startsAt : new Date(startsAt)
      const isMoved = start.getTime() !== booking.startsAt.getTime()
      if (!isMember) assertInTime(booking)
      if (booking.resourceId === null && (guests !== undefined || resourceId !== undefined)) throw new ApiException('VALIDATION_FAILED', 'This booking takes no resource.')
      const chosen = staffId ?? (booking.isAssigned ? (booking.staffId ?? undefined) : undefined)
      const party = guests ?? booking.guests ?? undefined
      const service = await this._availabilityService.findService(me, booking.serviceId, chosen)
      if (isMoved) assertBookable(start, service.business, isMember)
      // Giving it to someone keeps its resource, as long as it isn't blocked.
      const preferredResourceId = isMoved || (party ?? null) !== booking.guests ? undefined : (booking.resourceId ?? undefined)
      const keptPeriod = isMoved ? undefined : { startsAt: booking.startsAt, endsAt: booking.endsAt, busyUntil: booking.busyUntil }
      const slot = await this._availabilityService.take(manager, service, start, { keptPeriod, staffId: chosen, resourceId, preferredResourceId, guests: party, isAnyTime: isMember || !isMoved, exceptBookingId: id })
      const isOwn = booking.customerId === me.id
      // Someone taking a booking that waited for anyone changes nothing for its customer.
      isNews = !isOwn && (slot.startsAt.getTime() !== booking.startsAt.getTime() || (booking.isAssigned && slot.staffId !== booking.staffId) || (party ?? null) !== booking.guests)
      // The email about the change also says it's confirmed; a placeholder gets none.
      const isTold = isNews && (await manager.existsBy(UserEntity, { id: booking.customerId, email: Not(IsNull()) }))
      if (isOwn || isNews) booking.confirmationEmailSentAt = isTold ? new Date() : null
      Object.assign(booking, slot, { isOutsideHours: isMoved ? slot.isOutsideHours : booking.isOutsideHours, guests: party ?? null, isAssigned: booking.isAssigned || isChosen(service, staffId) || isSoon(slot.startsAt), ...confirmationOf(slot.startsAt, isMember || service.business.autoConfirm), unconfirmedEmailSentAt: null, reminderEmailSentAt: isMoved ? null : booking.reminderEmailSentAt })
    }, businessId)
    const booking = await this._read(id)
    if (isNews) void this._email('moved', booking)
    return booking
  }

  /**
   * Confirms a booking a client made. Confirming twice is fine.
   *
   * @param me The signed-in user, someone of its business.
   * @param id The booking's id.
   * @returns The booking, confirmed.
   * @throws ApiException `NOT_FOUND` (404) if there is no such booking for the user.
   * @throws ApiException `FORBIDDEN` (403) for its customer.
   * @throws ApiException `CONFLICT` (409) if it is cancelled or has started.
   */
  async confirm(me: AuthUser, id: number): Promise<Booking> {
    if (!(await this._findBooking(me, id)).isMember) throw new ApiException('FORBIDDEN', 'Only the business can confirm a booking.')
    await this._change(id, (_, booking) => {
      assertToCome(booking)
      booking.confirmedAt ??= new Date()
    })
    return this._read(id)
  }

  /**
   * Cancels a booking, which frees its time. It stays in the lists. Its customer is emailed if the
   * business does it, with the reason if it gives one. The business can until it ends, e.g. a walk-in entered by mistake.
   *
   * @param me The signed-in user, its customer or someone of its business.
   * @param id The booking's id.
   * @param dto Why, if they say, already validated by `cancelBookingSchema`.
   * @returns The booking, cancelled.
   * @throws ApiException `NOT_FOUND` (404) if there is no such booking for the user.
   * @throws ApiException `CONFLICT` (409) if it is already cancelled or over, or for its customer, has started or
   * starts in less than the notice it was booked with, unless they booked it less than {@link BOOKING_CANCEL_GRACE} ago.
   */
  async cancel(me: AuthUser, id: number, { reason }: CancelBookingDto): Promise<Booking> {
    const { isMember } = await this._findBooking(me, id)
    await this._change(id, (_, booking) => {
      if (!isMember) assertToCome(booking)
      if (booking.came !== null || booking.endsAt.getTime() <= Date.now()) throw new ApiException('CONFLICT', 'This booking is over.')
      if (!isMember && Date.now() - booking.createdAt.getTime() >= BOOKING_CANCEL_GRACE * 1000) assertInTime(booking)
      Object.assign(booking, { cancelledAt: new Date(), cancelledBy: booking.customerId === me.id ? 'customer' : 'business', cancelReason: reason ?? null })
    })
    const booking = await this._read(id)
    if (booking.customer.id !== me.id) void this._email('cancelled', booking)
    return booking
  }

  /**
   * Says whether the customer came, once the booking has started, and as often as needed.
   * A no-show frees what is left of the time.
   *
   * @param me The signed-in user, someone of its business.
   * @param id The booking's id.
   * @param dto Whether they came, already validated by `setAttendanceSchema`.
   * @returns The booking, `completed` or `no_show`.
   * @throws ApiException `NOT_FOUND` (404) if there is no such booking for the user.
   * @throws ApiException `FORBIDDEN` (403) for its customer.
   * @throws ApiException `CONFLICT` (409) if it is cancelled or hasn't started.
   * @throws QueryFailedError if they came after all but the time was given to someone else since; the exception filter
   * answers it as `SLOT_TAKEN`.
   */
  async setAttendance(me: AuthUser, id: number, { came }: SetAttendanceDto): Promise<Booking> {
    if (!(await this._findBooking(me, id)).isMember) throw new ApiException('FORBIDDEN', 'Only the business can say who came.')
    await this._change(id, (_, booking) => {
      if (booking.startsAt.getTime() > Date.now()) throw new ApiException('CONFLICT', "This booking hasn't started yet.")
      booking.came = came
    })
    return this._read(id)
  }

  //#endregion

  //#region Automatic assignment

  /**
   * Gives the bookings nobody has taken, that start in less than {@link BOOKING_CHANGE_NOTICE}, to whoever holds
   * their time. If they can't come anymore, to someone else who can; if nobody can, it is left as it is and tried
   * again. The business can still give it to anyone. Run every minute by `BookingsTasks`.
   */
  async assignUntaken(): Promise<void> {
    const due = () => ({ isAssigned: false, cancelledAt: IsNull(), came: IsNull(), startsAt: LessThan(new Date(Date.now() + BOOKING_CHANGE_NOTICE * 1000)), endsAt: MoreThan(new Date()) })
    const { manager } = this._bookingRepository
    for (const { id, businessId } of await this._bookingRepository.find({ select: { id: true, businessId: true }, where: due(), order: { startsAt: 'ASC', id: 'ASC' } })) {
      await manager.transaction(async (transaction) => {
        await lockTeam(transaction, businessId)
        // Read again: it may have been taken, moved or cancelled since.
        const booking = await transaction.findOneBy(BookingEntity, { id, ...due() })
        if (!booking) return
        const calendar = await Calendar.load(transaction, businessId, booking.startsAt, booking.endsAt)
        if (!calendar.isHeld(booking)) {
          const substitute = calendar.substituteFor(booking)
          if (!substitute) return
          await applyMoves(transaction, [{ bookingId: id, staffId: substitute.id }])
        }
        await transaction.update(BookingEntity, { id, ...due() }, { isAssigned: true })
      })
    }
  }

  //#endregion

  //#region Emails

  /**
   * Emails the customers whose booking to come is confirmed and who weren't told yet.
   * Confirmed by the business, or made by it. Also those of a placeholder
   * someone took over. Run every minute by `BookingsTasks`.
   */
  async sendConfirmations(): Promise<void> {
    const due = () => ({ confirmationEmailSentAt: IsNull(), cancelledAt: IsNull(), confirmedAt: Not(IsNull()), startsAt: MoreThan(new Date()) })
    const bookings = await this._bookingRepository.find({ select: { id: true }, where: { ...due(), customer: { email: Not(IsNull()) } }, order: { id: 'ASC' } })
    for (const { id } of bookings) {
      // Claimed one by one, so several instances don't send it twice.
      const { affected } = await this._bookingRepository.update({ id, ...due() }, { confirmationEmailSentAt: new Date() })
      const [booking] = affected ? await this._readAll({ id }) : []
      if (booking) await this._email('confirmed', booking)
    }
  }

  /**
   * Reminds customers of their confirmed booking, once, {@link BOOKING_REMINDER_NOTICE} before it starts.
   * Not those told it was confirmed or moved since: they know. One moved to another time is reminded of again.
   * Run every minute by `BookingsTasks`.
   */
  async remindCustomers(): Promise<void> {
    const due = () => ({
      cancelledAt: IsNull(),
      came: IsNull(),
      confirmedAt: Not(IsNull()),
      reminderEmailSentAt: IsNull(),
      startsAt: Between(new Date(), new Date(Date.now() + BOOKING_REMINDER_NOTICE * 1000)),
      confirmationEmailSentAt: Raw((column) => `${column} <= starts_at - make_interval(secs => ${BOOKING_REMINDER_NOTICE})`),
    })
    const bookings = await this._bookingRepository.find({ select: { id: true }, where: { ...due(), customer: { email: Not(IsNull()) } }, order: { id: 'ASC' } })
    for (const { id } of bookings) {
      const { affected } = await this._bookingRepository.update({ id, ...due() }, { reminderEmailSentAt: new Date() })
      const [booking] = affected ? await this._readAll({ id }) : []
      if (booking) await this._email('reminder', booking)
    }
  }

  /**
   * Tells the customers whose booking starts in less than {@link BOOKING_CHANGE_NOTICE} that the business hasn't confirmed
   * it, once, so they check before they come. It stays pending, and keeps its time. One made that late already said so.
   * Run every minute by `BookingsTasks`.
   */
  async warnUnconfirmed(): Promise<void> {
    const due = () => ({ ...unconfirmed(), unconfirmedEmailSentAt: IsNull(), startsAt: Between(new Date(), new Date(Date.now() + BOOKING_CHANGE_NOTICE * 1000)) })
    const bookings = await this._bookingRepository.find({ select: { id: true }, where: { ...due(), customer: { email: Not(IsNull()) } }, order: { id: 'ASC' } })
    for (const { id } of bookings) {
      const { affected } = await this._bookingRepository.update({ id, ...due() }, { unconfirmedEmailSentAt: new Date() })
      const [booking] = affected ? await this._readAll({ id }) : []
      if (booking) await this._email('unconfirmed', booking)
    }
  }

  /**
   * Emails the owners whose business has bookings to confirm, until it confirms or cancels them.
   * One email per business lists them all, as soon as one of them is due (see `isReminderDue`); the others then wait again.
   * Managers and staff have no inbox. Run every minute by `BookingsTasks`.
   */
  async remindBusinesses(): Promise<void> {
    const waiting = await this._bookingRepository.find({ select: { id: true, businessId: true, startsAt: true, confirmationRemindedAt: true }, where: unconfirmed() })
    for (const businessId of new Set(waiting.filter(isReminderDue).map((booking) => booking.businessId))) {
      const isClaimed = await this._bookingRepository.manager.transaction(async (manager) => {
        // Locked and read again, so several instances don't send it twice.
        await manager.findOne(BusinessEntity, { where: { id: businessId }, lock: { mode: 'for_no_key_update' } })
        if (!(await manager.findBy(BookingEntity, { businessId, ...unconfirmed() })).some(isReminderDue)) return false
        await manager.update(BookingEntity, { businessId, ...unconfirmed() }, { confirmationRemindedAt: new Date() })
        return true
      })
      if (isClaimed) await this._remind(businessId)
    }
  }

  /**
   * Emails the owner of a business the bookings it hasn't confirmed. It never throws: a failure is logged.
   *
   * @param businessId The business's id.
   */
  private async _remind(businessId: number): Promise<void> {
    try {
      const bookings = await this._readAll({ businessId, ...unconfirmed() })
      const { owner } = await this._bookingRepository.manager.findOneOrFail(BusinessEntity, { where: { id: businessId }, relations: { owner: true } })
      if (!bookings.length || !owner.isActive || !owner.email) return
      const link = this._configService.get('MAIL_FRONTEND_URL', { infer: true })
      await this._mailService.send(bookingsToConfirmMail({ email: owner.email, firstName: owner.firstName }, bookings, { link, supportEmail: this._configService.get('MAIL_SUPPORT_EMAIL', { infer: true }) }))
    } catch (error) {
      this._logger.error(`Couldn't remind business ${businessId} of its bookings to confirm`, error instanceof Error ? error.stack : error)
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
   * Checks that a booking is the user's, or their business's.
   * Any other answers exactly as an id no booking has, so ids tell nothing.
   *
   * @param me The signed-in user.
   * @param id The booking's id.
   * @returns Its business's id, and `isMember`: `true` for someone of that business, `false` for its customer.
   * @throws ApiException `NOT_FOUND` (404) for anyone else, or if there is no such booking.
   */
  private async _findBooking(me: AuthUser, id: number): Promise<{ businessId: number; isMember: boolean }> {
    const booking = await this._bookingRepository.findOneBy({ id })
    const isMember = Boolean(booking && (await this._staffService.findBusinessOrNull(me, booking.businessId)))
    if (!booking || (!isMember && booking.customerId !== me.id)) throw new ApiException('NOT_FOUND', 'This booking does not exist.')
    return { businessId: booking.businessId, isMember }
  }

  /**
   * Checks that a business takes the user's bookings.
   *
   * @param me The signed-in user, who isn't part of the business.
   * @param businessId The business's id.
   * @throws ApiException `CUSTOMER_BLOCKED` (403) if it blocked them.
   */
  private async _assertNotBlocked(me: AuthUser, businessId: number): Promise<void> {
    if (await this._bookingRepository.manager.existsBy(BlockedCustomerEntity, { businessId, customerId: me.id })) throw new ApiException('CUSTOMER_BLOCKED')
  }

  /**
   * Changes a booking, in one transaction. It is locked, so two changes don't mix.
   *
   * @param id The booking's id.
   * @param change Changes it, given the transaction and the booking.
   * @param businessId Its business's id, for a change that takes a time: the calendar is locked first.
   * @throws ApiException `NOT_FOUND` (404) if it was deleted in the meantime.
   * @throws ApiException `CONFLICT` (409) if it is cancelled.
   */
  private async _change(id: number, change: (manager: EntityManager, booking: BookingEntity) => Promise<void> | void, businessId?: number): Promise<void> {
    await this._bookingRepository.manager.transaction(async (manager) => {
      if (businessId !== undefined) await lockTeam(manager, businessId)
      const booking = await manager.findOne(BookingEntity, { where: { id }, lock: { mode: 'pessimistic_write' } })
      if (!booking) throw new ApiException('NOT_FOUND', 'This booking does not exist.')
      if (booking.cancelledAt) throw new ApiException('CONFLICT', 'This booking is cancelled.')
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
   * Some bookings as the API sends them, even if their service, person, resource, business or customer was deleted.
   *
   * @param where Which ones.
   * @returns The bookings, by date.
   */
  private async _readAll(where: FindOptionsWhere<BookingEntity>): Promise<Booking[]> {
    const bookings = await this._bookingRepository.find({ where, relations: { business: true, service: true, staff: { user: true }, resource: { type: true }, customer: true }, withDeleted: true, order: { startsAt: 'ASC', id: 'ASC' } })
    return bookings.map((booking) => booking.to())
  }

  //#endregion
}

//#region Helpers

/**
 * Whether a booking has its person from the start.
 *
 * @param service The service, with the people who perform it and their accounts.
 * @param staffId Who was chosen, if anyone.
 * @returns `true` if someone was chosen, only one person performs it or nobody has to; `false` if it waits for someone
 * of the business to take it.
 */
const isChosen = (service: ServiceEntity, staffId?: number): boolean => staffId !== undefined || !service.needsStaff() || service.staff.filter(({ user }) => user.isActive).length === 1

/**
 * Whether a booking starts too soon to wait for someone to take it.
 *
 * @param startsAt When it starts.
 * @returns `true` in less than {@link BOOKING_CHANGE_NOTICE}: it goes to whoever holds its time; `false` otherwise.
 */
const isSoon = (startsAt: Date): boolean => startsAt.getTime() - Date.now() < BOOKING_CHANGE_NOTICE * 1000

/**
 * Checks that a booking hasn't started.
 *
 * @param booking The booking.
 * @throws ApiException `CONFLICT` (409) if it has.
 */
function assertToCome(booking: BookingEntity): void {
  if (booking.startsAt.getTime() <= Date.now()) throw new ApiException('CONFLICT', 'This booking has already started.')
}

/**
 * Checks that a time can be asked for, free or not.
 *
 * @param startsAt When the booking would start.
 * @param business The business, for how far ahead it lets clients book.
 * @param byBusiness `true` if the business asks: any time from the current minute; `false` for a customer: as far ahead
 * as the business allows. One that has passed is then answered as a time that isn't free.
 * @throws ApiException `VALIDATION_FAILED` (400) otherwise.
 */
function assertBookable(startsAt: Date, { maxDaysAhead }: BusinessEntity, byBusiness: boolean): void {
  const ahead = startsAt.getTime() - Date.now()
  if (byBusiness && ahead <= -60_000) throw new ApiException('VALIDATION_FAILED', "You can't book a time in the past.")
  if (!byBusiness && ahead > maxDaysAhead * 86_400_000) throw new ApiException('VALIDATION_FAILED', `You can book up to ${formatDuration(maxDaysAhead * 86_400)} ahead.`)
}

/**
 * Checks that a customer may still move, change or cancel their booking.
 *
 * @param booking The booking.
 * @throws ApiException `CONFLICT` (409) if it starts in less than the notice it was booked with.
 */
function assertInTime(booking: BookingEntity): void {
  const notice = booking.changeNotice * 3_600
  if (booking.startsAt.getTime() - Date.now() < notice * 1000) throw new ApiException('CONFLICT', `It starts in less than ${formatDuration(notice)}: contact the business to change or cancel it.`)
}

/**
 * What a booking made or moved now waits for.
 *
 * @param startsAt When it starts.
 * @param isConfirmed `true` if the business makes it, or confirms automatically; `false` if its customer does: it waits.
 * @returns When it was confirmed, and from when the business's next reminder counts: at once for one that starts soon.
 */
function confirmationOf(startsAt: Date, isConfirmed: boolean): Pick<BookingEntity, 'confirmedAt' | 'confirmationRemindedAt'> {
  return { confirmedAt: isConfirmed ? new Date() : null, confirmationRemindedAt: isConfirmed || isSoon(startsAt) ? null : new Date() }
}

/**
 * Which bookings to come wait for the business to confirm them.
 *
 * @returns The conditions, as of now.
 */
const unconfirmed = () => ({ confirmedAt: IsNull(), cancelledAt: IsNull(), came: IsNull(), startsAt: MoreThan(new Date()) })

/**
 * Whether to remind the business of a booking it hasn't confirmed.
 *
 * @param booking The booking.
 * @returns `true` if it wasn't for {@link BOOKING_REMINDER_INTERVAL}, or {@link BOOKING_SOON_REMINDER_INTERVAL} once it starts
 * within that time, or not since {@link BOOKING_CHANGE_NOTICE} before the start; `false` otherwise.
 */
function isReminderDue({ startsAt, confirmationRemindedAt }: BookingEntity): boolean {
  if (!confirmationRemindedAt) return true
  const [start, last] = [startsAt.getTime(), confirmationRemindedAt.getTime()]
  const lastCall = start - BOOKING_CHANGE_NOTICE * 1000
  if (last < lastCall && lastCall <= Date.now()) return true
  const interval = start - Date.now() <= BOOKING_REMINDER_INTERVAL * 1000 ? BOOKING_SOON_REMINDER_INTERVAL : BOOKING_REMINDER_INTERVAL
  return Date.now() - last >= interval * 1000
}

//#endregion
