import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import type { EntityManager } from 'typeorm'

import { SLOT_STEP, closingOf, isDate, minutesOf, weekdayOf, zonedDate, zonedInstant } from '@bookie/kit'
import type { AuthUser, Availability, BlockedTime, CreateBlockedTimeDto, FindAvailabilityDto, OpeningHours, Period, SetOpeningHoursDto, Slot, SlotOptions } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { Calendar, applyMoves, bookingsToCome, lockTeam, moveUntaken, occurrencesOf } from '@/common/utils/calendar.util'
import { AvailabilityEntity } from '@/modules/availability/entities/availability.entity'
import type { BookingEntity } from '@/modules/bookings/entities/booking.entity'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'
import { StaffService } from '@/modules/staff/staff.service'
import { ResourceEntity } from '@/modules/resources/entities/resource.entity'

/**
 * The calendar of businesses (`availabilities`), and when their services can be booked.
 * The weekly hours and the blocked times are stored; the free times are worked out from them, and from
 * the bookings ({@link Calendar}).
 */
@Injectable()
export class AvailabilityService {
  constructor(
    @InjectRepository(AvailabilityEntity) private readonly _availabilityRepository: Repository<AvailabilityEntity>,
    private readonly _staffService: StaffService
  ) {}

  //#region Availability

  /**
   * The times a service can start on a date, and who is free to perform it then.
   *
   * @param me The signed-in user, of any role, or `undefined` for a visitor.
   * @param dto The service, the date and maybe the person, already validated by `findAvailabilitySchema`.
   * @returns The times, every {@link SLOT_STEP} minutes from each opening; none on a closed day, nor, but for the people
   * of the business, further ahead than it lets clients book.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, it is hidden and the user isn't
   * part of its business, or `staffId` doesn't perform it.
   * @throws ApiException `VALIDATION_FAILED` (400) for `guests` without a resource.
   */
  async find(me: AuthUser | undefined, { serviceId, date, staffId, guests }: FindAvailabilityDto): Promise<Availability> {
    const service = await this.findService(me, serviceId, staffId)
    if (guests !== undefined && service.resourceTypeId === null) throw new ApiException('VALIDATION_FAILED', 'This service is not booked for a number of guests.')
    const { manager } = this._availabilityRepository
    const slots = await this._slotsOf(service, date, await this._loadDay(manager, service, date), { staffId, guests }, manager)
    const isMember = Boolean(me && (await this._staffService.findBusinessOrNull(me, service.businessId)))
    const latest = Date.now() + service.business.maxDaysAhead * DAY * MINUTE
    return { serviceId, date, timezone: service.business.timezone, slots: isMember ? slots : slots.filter(({ startsAt }) => Date.parse(startsAt) <= latest) }
  }

  /**
   * A service the user may book, for the bookings too.
   *
   * @param me The signed-in user, of any role, or `undefined` for a visitor.
   * @param serviceId The service's id.
   * @param staffId Someone who must perform it, if given.
   * @returns The service, with its business, and the people who perform it with their accounts.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, it is hidden or its business paused and the user
   * isn't part of its business, or `staffId` doesn't perform it.
   */
  async findService(me: AuthUser | undefined, serviceId: number, staffId?: number): Promise<ServiceEntity> {
    const service = await this._availabilityRepository.manager.findOne(ServiceEntity, { where: { id: serviceId }, relations: { business: true, staff: { user: true } } })
    const isOpen = Boolean(service?.isActive && !service.business.pausedAt)
    const isMember = Boolean(!isOpen && service && me && (await this._staffService.findBusinessOrNull(me, service.businessId)))
    if (service?.isActive && !isOpen && !isMember) throw new ApiException('NOT_FOUND', "This business doesn't take bookings at the moment.")
    if (!service || !(isOpen || isMember)) throw new ApiException('NOT_FOUND', 'This service does not exist.')
    if (staffId !== undefined && !service.staff.some(({ id }) => id === staffId)) throw new ApiException('NOT_FOUND', 'This staff member does not perform this service.')
    return service
  }

  /**
   * Takes a time for a booking, until the transaction ends or the booking is saved.
   * Someone with nothing then is chosen first; else a booking nobody has taken is moved out of the way.
   * A resource is the smallest one that is big enough, unless one is preferred. With `isAnyTime`, it may start between two of the times offered,
   * or while the business is closed, but not during a blocked time. The break after it only has to be free of other
   * bookings.
   *
   * @param manager The transaction, which locked no booking before calling `lockTeam`.
   * @param service The service, from {@link AvailabilityService#findService}.
   * @param startsAt When it starts.
   * @param options Who or which resource, and the booking being moved.
   * @returns Who performs it or holds its time, which resource is kept, and when. `isOutsideHours` is `true` if the
   * business is closed for a part of it, `false` otherwise.
   * @throws ApiException `NOT_FOUND` (404) if the service was deleted in the meantime.
   * @throws ApiException `SLOT_TAKEN` (409) if nobody can perform it then, or it needs a resource and none is free.
   */
  async take(manager: EntityManager, service: ServiceEntity, startsAt: Date, options: SlotOptions): Promise<Period & { staffId: number | null; resourceId: number | null; isOutsideHours: boolean }> {
    await lockTeam(manager, service.businessId)
    if (!(await manager.existsBy(ServiceEntity, { id: service.id }))) throw new ApiException('NOT_FOUND', 'This service does not exist.')
    const date = zonedDate(startsAt, service.business.timezone)
    const period = options.keptPeriod ?? periodOf(service, startsAt)
    if (!options.isAnyTime) {
      const slots = await this._slotsOf(service, date, await this._loadDay(manager, service, date), options, manager)
      if (!slots.some((slot) => Date.parse(slot.startsAt) === startsAt.getTime())) throw new ApiException('SLOT_TAKEN')
    }
    const calendar = await Calendar.load(manager, service.businessId, period.startsAt, period.endsAt)
    const isOutsideHours = !isOpenDuring(await manager.findBy(AvailabilityEntity, { type: 'hours', businessId: service.businessId }), service.business.timezone, period)

    let resourceId: number | null = null
    if (service.resourceTypeId !== null) {
      const resources = resourcesFor(calendar, service.resourceTypeId, period, options)
      const resource = resources.find(({ id }) => id === options.preferredResourceId) ?? resources[0]
      if (!resource) throw new ApiException('SLOT_TAKEN')
      resourceId = resource.id
    }
    if (!service.needsStaff()) return { ...period, staffId: null, resourceId, isOutsideHours }

    const candidates = performersOf(service, calendar, options).filter((member) => calendar.movesFor(member, period, options.exceptBookingId))
    const chosen = candidates.find((member) => calendar.isFree(member, period, options.exceptBookingId)) ?? candidates[0]
    if (!chosen) throw new ApiException('SLOT_TAKEN')
    await applyMoves(manager, calendar.movesFor(chosen, period, options.exceptBookingId)!)
    return { ...period, staffId: chosen.id, resourceId, isOutsideHours }
  }

  //#endregion

  //#region Opening hours

  /**
   * The week of a business.
   *
   * @param me The signed-in user, someone of the business.
   * @param businessId The business's id.
   * @returns The week, from Monday, and the bookings to come outside of it, but those the business chose to have there.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or the user isn't part of it.
   */
  async readHours(me: AuthUser, businessId: number): Promise<OpeningHours> {
    const { timezone } = await this._staffService.findBusiness(me, businessId)
    const hours = await this._availabilityRepository.find({ where: { type: 'hours', businessId }, order: { weekday: 'ASC', opensAt: 'ASC' } })
    const outside = (await bookingsToCome(this._availabilityRepository.manager, { businessId, isOutsideHours: false })).filter((booking) => !isOpenDuring(hours, timezone, booking))
    return { businessId, hours: hours.map((range) => range.toRange()), bookings: outside.map((booking) => booking.to()) }
  }

  /**
   * Replaces the week of a business.
   * Locks its calendar, so two weeks saved together don't mix, nor does a booking being made. Bookings to come outside
   * the new hours stay, and are given with them, for the business to move or cancel.
   *
   * @param me The signed-in user, someone of the business.
   * @param dto The whole week, already validated by `setOpeningHoursSchema`.
   * @returns The week as it is now, and the bookings to come outside of it.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or the user isn't part of it.
   */
  async setHours(me: AuthUser, { businessId, hours }: SetOpeningHoursDto): Promise<OpeningHours> {
    await this._staffService.findBusiness(me, businessId)
    await this._availabilityRepository.manager.transaction(async (manager) => {
      await lockTeam(manager, businessId)
      await manager.delete(AvailabilityEntity, { type: 'hours', businessId })
      await manager.save(hours.map(({ weekday, opensAt, closesAt }) => manager.create(AvailabilityEntity, { type: 'hours', businessId, weekday, opensAt: minutesOf(opensAt), closesAt: closingOf(opensAt, closesAt) })))
    })
    return this.readHours(me, businessId)
  }

  //#endregion

  //#region Blocked time

  /**
   * Blocks a time in a business's calendar, for everyone, one person or one resource, once or every week.
   * Two dates block whole days, from midnight to midnight in the business's time zone. A person's time can
   * only be blocked within the opening hours; a resource's or the whole business's, at any time. An owner's own time
   * is blocked in all of their businesses. Nothing can be blocked in
   * the past, but today can still be blocked whole.
   *
   * The bookings to come then stay, and are given with it, for the business to move or cancel. Only those
   * nobody has taken go to someone else, if there is anyone.
   *
   * @param me The signed-in user, someone of the business.
   * @param dto The time, already validated by `createBlockedTimeSchema`.
   * @returns The blocked time, and the bookings to come during it.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or person or resource in it, or the user
   * isn't part of the business.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:mod` ability, unless it is for the user.
   * @throws ApiException `VALIDATION_FAILED` (400) for a time in the past, or a person's outside the
   * opening hours.
   */
  async block(me: AuthUser, { businessId, staffId, resourceId, startsAt, endsAt, weekly, reason }: CreateBlockedTimeDto): Promise<BlockedTime> {
    const { timezone } = await this._staffService.findBusiness(me, businessId)
    if (staffId !== null) await this._staffService.assertWorksFor(businessId, staffId)
    if (resourceId !== null && !(await this._availabilityRepository.manager.existsBy(ResourceEntity, { id: resourceId, businessId }))) throw new ApiException('NOT_FOUND', 'This resource does not exist.')
    await this._assertCanBlock(me, businessId, staffId)

    const wholeDays = isDate(startsAt)
    const start = wholeDays ? zonedInstant(startsAt, 0, timezone) : new Date(startsAt)
    const end = wholeDays ? zonedInstant(endsAt, DAY, timezone) : new Date(endsAt)
    // Times are chosen to the minute, so the current one isn't past yet.
    const isPast = wholeDays ? startsAt < zonedDate(new Date(), timezone) : start.getTime() <= Date.now() - MINUTE
    if (isPast) throw new ApiException('VALIDATION_FAILED', "You can't block a time in the past.")
    if (staffId !== null) await (wholeDays ? this._assertOpenBetween(businessId, startsAt, endsAt) : this._assertWithinHours(businessId, timezone, start, end))

    const block = await this._availabilityRepository.manager.transaction(async (manager) => {
      const businessIds = staffId === null ? [businessId] : await this._workplacesOf(manager, staffId)
      await lockTeam(manager, ...businessIds)
      const saved = await manager.save(manager.create(AvailabilityEntity, { type: 'blocked', businessId, staffId, resourceId, startsAt: start, endsAt: end, weekly, reason }))
      if (staffId !== null) for (const id of businessIds) await moveUntaken(manager, id)
      return saved
    })
    return (await this._withBookings(me, [block], businessId, timezone))[0]!
  }

  /**
   * Lists the blocked times of a business, by date, past ones included, with the bookings to come during each.
   *
   * @param me The signed-in user, someone of the business.
   * @param businessId The business's id.
   * @returns The blocked times, empty if there is none.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or the user isn't part of it.
   */
  async listBlocked(me: AuthUser, businessId: number): Promise<BlockedTime[]> {
    const { timezone } = await this._staffService.findBusiness(me, businessId)
    const blocked = await this._availabilityRepository.find({ where: { type: 'blocked', businessId }, order: { startsAt: 'ASC', id: 'ASC' } })
    return this._withBookings(me, blocked, businessId, timezone)
  }

  /**
   * Unblocks a time: it can be booked again.
   * One of another business answers exactly as an id that doesn't exist, so ids tell nothing.
   *
   * @param me The signed-in user, someone of the business.
   * @param id The id of the blocked time.
   * @throws ApiException `NOT_FOUND` (404) if there is none, or the user isn't part of its business.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:mod` ability, unless it is for the user.
   */
  async unblock(me: AuthUser, id: number): Promise<void> {
    const block = await this._availabilityRepository.findOneBy({ id, type: 'blocked' })
    if (!block || !(await this._staffService.findBusinessOrNull(me, block.businessId))) throw new ApiException('NOT_FOUND', 'This blocked time does not exist.')
    await this._assertCanBlock(me, block.businessId, block.staffId)
    await this._availabilityRepository.delete({ id })
  }

  //#endregion

  //#region Helpers

  /**
   * Reads the calendar of a service's business on a date.
   *
   * @param manager The transaction, or the default manager.
   * @param service The service, with its business.
   * @param date The date, as `YYYY-MM-DD`, where the business is.
   * @returns The calendar, from midnight until the last service that starts that day ends.
   */
  private _loadDay(manager: EntityManager, { businessId, business, duration }: ServiceEntity, date: string): Promise<Calendar> {
    return Calendar.load(manager, businessId, zonedInstant(date, 0, business.timezone), zonedInstant(date, DAY + duration, business.timezone))
  }

  /**
   * The times a service can start on a date.
   * The business must be open for the whole service, and someone who performs it must be free, or be once
   * a booking nobody has taken goes to someone else; for a service that takes a resource, one must be free too, or only
   * that. Times that have passed are left out. Those of a night that started the day before are included.
   *
   * @param service The service, from {@link AvailabilityService#findService}.
   * @param date The date, as `YYYY-MM-DD`, where the business is.
   * @param calendar The calendar of that day.
   * @param options Who or which resource, and the booking being moved.
   * @param manager The transaction, or the default manager.
   * @returns The times, in order.
   */
  private async _slotsOf(service: ServiceEntity, date: string, calendar: Calendar, options: SlotOptions, manager: EntityManager): Promise<Slot[]> {
    const { businessId, business } = service
    const performers = performersOf(service, calendar, options)
    const hours = await manager.findBy(AvailabilityEntity, { type: 'hours', businessId })
    const [midnight, nextMidnight] = [0, DAY].map((minutes) => zonedInstant(date, minutes, business.timezone).getTime()) as [number, number]

    const slots: Slot[] = []
    for (const { startsAt: opening, endsAt: closing } of openPeriods(hours, date, business.timezone)) {
      for (let start = opening.getTime(); start < nextMidnight && start + service.duration * MINUTE <= closing.getTime(); start += SLOT_STEP * MINUTE) {
        if (start < midnight || start <= Date.now()) continue
        const period = periodOf(service, new Date(start))
        const staffIds = performers.filter((member) => calendar.movesFor(member, period, options.exceptBookingId)).map(({ id }) => id)
        if (service.needsStaff() && !staffIds.length) continue
        if (service.resourceTypeId === null || resourcesFor(calendar, service.resourceTypeId, period, options).length) slots.push({ startsAt: period.startsAt.toISOString(), endsAt: period.endsAt.toISOString(), staffIds })
      }
    }
    return slots
  }

  /**
   * Blocked times as the API sends them, each with the bookings to come it should have prevented.
   * For the user's own time, those in their other businesses too; nobody else is shown these.
   *
   * @param me The signed-in user, someone of the business.
   * @param blocks Some blocked times of the business.
   * @param businessId The business's id.
   * @param timezone Its time zone.
   * @returns The blocked times, in the same order.
   */
  private async _withBookings(me: AuthUser, blocks: AvailabilityEntity[], businessId: number, timezone: string): Promise<BlockedTime[]> {
    const { manager } = this._availabilityRepository
    const mine = await manager.findOneBy(StaffEntity, { businessId, userId: me.id })
    const bookings = await bookingsToCome(manager, { businessId }, { staff: { userId: me.id } })
    const concerns = (block: AvailabilityEntity, booking: BookingEntity) => {
      if (block.staffId !== null && block.staffId === mine?.id) return booking.staff?.userId === me.id
      if (block.staffId !== null) return booking.staffId === block.staffId
      return booking.businessId === businessId && (block.resourceId === null || booking.resourceId === block.resourceId)
    }
    return blocks.map((block) => {
      const affected = bookings.filter((booking) => concerns(block, booking) && occurrencesOf(block, timezone, booking.startsAt, booking.endsAt).length)
      return block.toBlockedTime(affected.map((booking) => booking.to()))
    })
  }

  /**
   * The businesses someone works for: several for an owner, else one.
   *
   * @param manager The transaction.
   * @param staffId Their place in one of them.
   * @returns The ids of the businesses.
   */
  private async _workplacesOf(manager: EntityManager, staffId: number): Promise<number[]> {
    const { userId } = await manager.findOneByOrFail(StaffEntity, { id: staffId })
    return (await manager.findBy(StaffEntity, { userId })).map(({ businessId }) => businessId)
  }

  /**
   * Checks that the user may block or unblock a time: with the `staff:mod` ability, anyone's; without it,
   * only their own.
   *
   * @param me The signed-in user, someone of the business.
   * @param businessId The business's id.
   * @param staffId The person it is for, or `null` for a resource or the whole business.
   * @throws ApiException `FORBIDDEN` (403) otherwise.
   */
  private async _assertCanBlock(me: AuthUser, businessId: number, staffId: number | null): Promise<void> {
    if (me.abilities.includes('staff:mod')) return
    if (staffId === null || !(await this._availabilityRepository.manager.existsBy(StaffEntity, { id: staffId, businessId, userId: me.id }))) throw new ApiException('FORBIDDEN', 'You can only block your own time.')
  }

  /**
   * Checks that a business is open on at least one of the days to block for a person, if only until the night before ends.
   * Closed days in between are fine: a week of holidays runs over the weekend.
   *
   * @param businessId The business's id.
   * @param from The first day, as `YYYY-MM-DD`.
   * @param to The last day, included.
   * @throws ApiException `VALIDATION_FAILED` (400) if it is closed on all of them.
   */
  private async _assertOpenBetween(businessId: number, from: string, to: string): Promise<void> {
    const days = Math.min(7, (Date.parse(to) - Date.parse(from)) / (DAY * MINUTE) + 1)
    const weekdays = Array.from({ length: days }, (_, day) => ((weekdayOf(from) - 1 + day) % 7) + 1)
    const hours = await this._availabilityRepository.findBy({ type: 'hours', businessId })
    const isOpen = hours.some(({ weekday, closesAt }) => weekdays.includes(weekday!) || (closesAt! > DAY && weekdays.includes((weekday! % 7) + 1)))
    if (!isOpen) throw new ApiException('VALIDATION_FAILED', 'The business is closed then.')
  }

  /**
   * Checks that a time to block for a person starts and ends while the business is open, on the same day or
   * the same night. It may run over a break.
   *
   * @param businessId The business's id.
   * @param timezone The business's time zone.
   * @param start When the time starts.
   * @param end When it ends.
   * @throws ApiException `VALIDATION_FAILED` (400) otherwise.
   */
  private async _assertWithinHours(businessId: number, timezone: string, start: Date, end: Date): Promise<void> {
    const date = zonedDate(start, timezone)
    const hours = await this._availabilityRepository.findBy({ type: 'hours', businessId })
    // Within what opens that day, or opened the day before and closes after midnight.
    const isWithinDay = [addDays(date, -1), date].some((day) => {
      const ranges = rangesOn(hours, day, timezone)
      return ranges.some(({ startsAt, endsAt }) => startsAt <= start && start < endsAt) && ranges.some(({ startsAt, endsAt }) => startsAt < end && end <= endsAt)
    })
    if (!isWithinDay && !isOpenDuring(hours, timezone, { startsAt: start, endsAt: end })) throw new ApiException('VALIDATION_FAILED', "A staff member's time can only be blocked within the opening hours of one day. Send dates to block whole days.")
  }

  //#endregion
}

//#region Helpers

/**
 * Who could be booked for a service, free or not.
 *
 * @param service The service, with the people who perform it.
 * @param calendar The calendar of its business.
 * @param options The only person it may be, if any.
 * @returns The people, from the calendar's team.
 */
const performersOf = (service: ServiceEntity, calendar: Calendar, { staffId }: SlotOptions): StaffEntity[] => calendar.team.filter(({ id }) => (staffId === undefined || id === staffId) && service.staff.some((member) => member.id === id))

/**
 * The time a booking of a service takes, with the break after it.
 *
 * @param service The service.
 * @param startsAt When it starts.
 * @returns The time; `busyUntil` is `null` without a break.
 */
const periodOf = ({ duration, breakAfter }: ServiceEntity, startsAt: Date): Period => {
  const endsAt = new Date(startsAt.getTime() + duration * MINUTE)
  return { startsAt, endsAt, busyUntil: breakAfter ? new Date(endsAt.getTime() + breakAfter * MINUTE) : null }
}

/**
 * Whether a business is open for the whole of a period.
 *
 * @param hours Its week, in any order.
 * @param timezone Its time zone.
 * @param period The period.
 * @returns `true` if it doesn't close from its start to its end; `false` otherwise.
 */
function isOpenDuring(hours: AvailabilityEntity[], timezone: string, { startsAt, endsAt }: Period): boolean {
  return openPeriods(hours, zonedDate(startsAt, timezone), timezone).some((open) => open.startsAt <= startsAt && endsAt <= open.endsAt)
}

/**
 * When a business is open around a date: that day, the one before, whose night may run into it, and the one after, which a
 * service may run into. Ranges that touch are made one, at midnight too: a service can run from one into the next.
 *
 * @param hours Its week, in any order.
 * @param date The date, as `YYYY-MM-DD`, where the business is.
 * @param timezone Its time zone.
 * @returns The periods, earliest first, with a gap between each.
 */
function openPeriods(hours: AvailabilityEntity[], date: string, timezone: string): Period[] {
  const ranges = [-1, 0, 1].flatMap((days) => rangesOn(hours, addDays(date, days), timezone)).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
  const periods: Period[] = []
  for (const range of ranges) {
    const last = periods.at(-1)
    if (!last || last.endsAt < range.startsAt) periods.push(range)
    else if (last.endsAt < range.endsAt) last.endsAt = range.endsAt
  }
  return periods
}

/**
 * The ranges that open on a date, as instants.
 *
 * @param hours The week of the business, in any order.
 * @param date The date, as `YYYY-MM-DD`, where the business is.
 * @param timezone Its time zone.
 * @returns The ranges, even if they close the next day, without any the clocks skip.
 */
const rangesOn = (hours: AvailabilityEntity[], date: string, timezone: string): Period[] =>
  hours
    .filter(({ weekday }) => weekday === weekdayOf(date))
    .map(({ opensAt, closesAt }) => ({ startsAt: zonedInstant(date, opensAt!, timezone), endsAt: zonedInstant(date, closesAt!, timezone) }))
    .filter(({ startsAt, endsAt }) => startsAt < endsAt)

/**
 * A date some days from another.
 *
 * @param date The date, as `YYYY-MM-DD`.
 * @param days How many days later, or before if negative.
 * @returns The date, as `YYYY-MM-DD`.
 */
const addDays = (date: string, days: number): string => new Date(Date.parse(date) + days * DAY * MINUTE).toISOString().slice(0, 10)

/**
 * The resources a booking could take.
 *
 * @param calendar The calendar of that day.
 * @param typeId The type the service books.
 * @param period When.
 * @param options For how many guests, and which resource if it must be one.
 * @returns The free resources, the smallest first.
 */
const resourcesFor = (calendar: Calendar, typeId: number, period: Period, { resourceId, guests = 1, exceptBookingId }: SlotOptions): ResourceEntity[] =>
  calendar.resourcesFor(typeId, guests, period, exceptBookingId).filter(({ id }) => resourceId === undefined || id === resourceId)

/**
 * A minute, in milliseconds.
 */
const MINUTE = 60_000

/**
 * A day, in minutes: as a time of day, the next midnight.
 */
const DAY = 24 * 60

//#endregion
