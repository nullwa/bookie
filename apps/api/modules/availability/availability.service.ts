import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, IsNull, LessThan, MoreThan, Not, Repository } from 'typeorm'
import type { EntityManager } from 'typeorm'

import { SLOT_STEP, isDate, minutesOf, weekdayOf, zonedDate, zonedInstant } from '@bookie/kit'
import type { AuthUser, Availability, BlockedTime, CreateBlockedTimeDto, FindAvailabilityDto, OpeningHours, SetOpeningHoursDto, Slot } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { AvailabilityEntity } from '@/modules/availability/entities/availability.entity'
import { BookingEntity } from '@/modules/bookings/entities/booking.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'
import { StaffService } from '@/modules/staff/staff.service'

/**
 * The calendar of businesses (`availabilities`), and when their services can be booked.
 * The weekly hours and the blocked times are stored; the free times are worked out from them, and from
 * the bookings.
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
   * @param me The signed-in user, of any role.
   * @param dto The service, the date and maybe the person, already validated by `findAvailabilitySchema`.
   * @returns The times, every {@link SLOT_STEP} minutes from each opening; none on a closed day.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, it is hidden and the user isn't
   * part of its business, or `staffId` doesn't perform it.
   */
  async find(me: AuthUser, { serviceId, date, staffId }: FindAvailabilityDto): Promise<Availability> {
    const service = await this.findService(me, serviceId, staffId)
    return { serviceId, date, timezone: service.business.timezone, slots: await this.slotsOf(service, date, { staffId }) }
  }

  /**
   * A service the user may book, for the bookings too.
   *
   * @param me The signed-in user, of any role.
   * @param serviceId The service's id.
   * @param staffId Someone who must perform it, if given.
   * @returns The service, with its business, and the people who perform it with their accounts.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, it is hidden and the user isn't
   * part of its business, or `staffId` doesn't perform it.
   */
  async findService(me: AuthUser, serviceId: number, staffId?: number): Promise<ServiceEntity> {
    const service = await this._availabilityRepository.manager.findOne(ServiceEntity, { where: { id: serviceId }, relations: { business: true, staff: { user: true } } })
    if (!service || !(service.isActive || (await this._staffService.findBusinessOrNull(me, service.businessId)))) throw new ApiException('NOT_FOUND', 'This service does not exist.')
    if (staffId !== undefined && !service.staff.some(({ id }) => id === staffId)) throw new ApiException('NOT_FOUND', 'This staff member does not perform this service.')
    return service
  }

  /**
   * The times a service can start on a date, for the bookings too.
   * The business must be open for the whole service, with nothing blocked in its calendar for everyone or
   * for the person. The person's account must be active, without a booking then, even in another business
   * of the same owner. Times that have passed are left out.
   *
   * @param service The service, from {@link AvailabilityService#findService}.
   * @param date The date, as `YYYY-MM-DD`, where the business is.
   * @param options `staffId` for one person only, `exceptBookingId` to count a booking as free (the one
   * being moved), and `manager` to read in a transaction.
   * @returns The times, in order.
   */
  async slotsOf(service: ServiceEntity, date: string, { staffId, exceptBookingId, manager = this._availabilityRepository.manager }: { staffId?: number; exceptBookingId?: number; manager?: EntityManager }): Promise<Slot[]> {
    const { businessId, business } = service
    const performers = service.staff.filter(({ id, user }) => user.isActive && (staffId === undefined || id === staffId)).sort((a, b) => a.id - b.id)
    const at = (minutes: number) => zonedInstant(date, minutes, business.timezone)
    // One after the other: a transaction has a single connection.
    const hours = await manager.find(AvailabilityEntity, { where: { type: 'hours', businessId, weekday: weekdayOf(date) }, order: { opensAt: 'ASC' } })
    const thatDay = { startsAt: LessThan(at(DAY)), endsAt: MoreThan(at(0)) }
    const blocked = await manager.findBy(AvailabilityEntity, { type: 'blocked', businessId, ...thatDay })
    const booked = await manager.find(BookingEntity, {
      where: { staff: { userId: In(performers.map(({ userId }) => userId)) }, cancelledAt: IsNull(), ...thatDay, ...(exceptBookingId !== undefined && { id: Not(exceptBookingId) }) },
      relations: { staff: true },
    })

    const slots: Slot[] = []
    for (const { opensAt, closesAt } of joined(hours)) {
      const closing = at(closesAt).getTime()
      for (let start = at(opensAt).getTime(); start + service.duration * MINUTE <= closing; start += SLOT_STEP * MINUTE) {
        if (start <= Date.now()) continue
        const end = start + service.duration * MINUTE
        const overlaps = ({ startsAt, endsAt }: { startsAt: Date | null; endsAt: Date | null }) => startsAt!.getTime() < end && endsAt!.getTime() > start
        const [blocks, bookings] = [blocked.filter(overlaps), booked.filter(overlaps)]
        const free = performers.filter(({ id, userId }) => !blocks.some((block) => block.staffId === null || block.staffId === id) && !bookings.some(({ staff }) => staff.userId === userId))
        if (free.length) slots.push({ startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString(), staffIds: free.map(({ id }) => id) })
      }
    }
    return slots
  }

  //#endregion

  //#region Opening hours

  /**
   * The week of a business.
   *
   * @param me The signed-in user, someone of the business.
   * @param businessId The business's id.
   * @returns The week, from Monday.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or the user isn't part of it.
   */
  async readHours(me: AuthUser, businessId: number): Promise<OpeningHours> {
    await this._staffService.findBusiness(me, businessId)
    const hours = await this._availabilityRepository.find({ where: { type: 'hours', businessId }, order: { weekday: 'ASC', opensAt: 'ASC' } })
    return { businessId, hours: hours.map((range) => range.toRange()) }
  }

  /**
   * Replaces the week of a business.
   * Locks the business, so two weeks saved together don't mix.
   *
   * @param me The signed-in user, someone of the business.
   * @param dto The whole week, already validated by `setOpeningHoursSchema`.
   * @returns The week as it is now.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or the user isn't part of it.
   */
  async setHours(me: AuthUser, { businessId, hours }: SetOpeningHoursDto): Promise<OpeningHours> {
    await this._staffService.findBusiness(me, businessId)
    await this._availabilityRepository.manager.transaction(async (manager) => {
      await manager.findOne(BusinessEntity, { where: { id: businessId }, lock: { mode: 'pessimistic_write' } })
      await manager.delete(AvailabilityEntity, { type: 'hours', businessId })
      await manager.save(hours.map(({ weekday, opensAt, closesAt }) => manager.create(AvailabilityEntity, { type: 'hours', businessId, weekday, opensAt: minutesOf(opensAt), closesAt: minutesOf(closesAt) })))
    })
    return this.readHours(me, businessId)
  }

  //#endregion

  //#region Blocked time

  /**
   * Blocks a time in a business's calendar, for everyone or for one person.
   * Two dates block whole days, from midnight to midnight in the business's time zone. A person's time can
   * only be blocked within the opening hours; the whole business's, at any time. Nothing can be blocked in
   * the past, but today can still be blocked whole.
   *
   * @param me The signed-in user, someone of the business.
   * @param dto The time, already validated by `createBlockedTimeSchema`.
   * @returns The blocked time.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business or person in it, or the user
   * isn't part of the business.
   * @throws ApiException `FORBIDDEN` (403) without the `staff:mod` ability, unless it is for the user.
   * @throws ApiException `VALIDATION_FAILED` (400) for a time in the past, or a person's outside the
   * opening hours.
   */
  async block(me: AuthUser, { businessId, staffId, startsAt, endsAt, reason }: CreateBlockedTimeDto): Promise<BlockedTime> {
    const { timezone } = await this._staffService.findBusiness(me, businessId)
    if (staffId !== null) await this._staffService.assertWorksFor(businessId, staffId)
    await this._assertCanBlock(me, businessId, staffId)

    const wholeDays = isDate(startsAt)
    const start = wholeDays ? zonedInstant(startsAt, 0, timezone) : new Date(startsAt)
    const end = wholeDays ? zonedInstant(endsAt, DAY, timezone) : new Date(endsAt)
    // Times are chosen to the minute, so the current one isn't past yet.
    const isPast = wholeDays ? startsAt < zonedDate(new Date(), timezone) : start.getTime() <= Date.now() - MINUTE
    if (isPast) throw new ApiException('VALIDATION_FAILED', "You can't block a time in the past.")
    if (staffId !== null) await (wholeDays ? this._assertOpenBetween(businessId, startsAt, endsAt) : this._assertWithinHours(businessId, timezone, start, end))
    return (await this._availabilityRepository.save(this._availabilityRepository.create({ type: 'blocked', businessId, staffId, startsAt: start, endsAt: end, reason }))).toBlockedTime()
  }

  /**
   * Lists the blocked times of a business, by date, past ones included.
   *
   * @param me The signed-in user, someone of the business.
   * @param businessId The business's id.
   * @returns The blocked times, empty if there is none.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or the user isn't part of it.
   */
  async listBlocked(me: AuthUser, businessId: number): Promise<BlockedTime[]> {
    await this._staffService.findBusiness(me, businessId)
    const blocked = await this._availabilityRepository.find({ where: { type: 'blocked', businessId }, order: { startsAt: 'ASC', id: 'ASC' } })
    return blocked.map((block) => block.toBlockedTime())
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
   * Checks that the user may block or unblock a time: with the `staff:mod` ability, anyone's; without it,
   * only their own.
   *
   * @param me The signed-in user, someone of the business.
   * @param businessId The business's id.
   * @param staffId The person it is for, or `null` for the whole business.
   * @throws ApiException `FORBIDDEN` (403) otherwise.
   */
  private async _assertCanBlock(me: AuthUser, businessId: number, staffId: number | null): Promise<void> {
    if (me.abilities.includes('staff:mod')) return
    if (staffId === null || !(await this._availabilityRepository.manager.existsBy(StaffEntity, { id: staffId, businessId, userId: me.id }))) throw new ApiException('FORBIDDEN', 'You can only block your own time.')
  }

  /**
   * Checks that a business opens on at least one of the days to block for a person.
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
    if (!(await this._availabilityRepository.existsBy({ type: 'hours', businessId, weekday: In(weekdays) }))) throw new ApiException('VALIDATION_FAILED', 'The business is closed then.')
  }

  /**
   * Checks that a time to block for a person starts and ends while the business is open, on the same day.
   * It may run over a break.
   *
   * @param businessId The business's id.
   * @param timezone The business's time zone.
   * @param start When the time starts.
   * @param end When it ends.
   * @throws ApiException `VALIDATION_FAILED` (400) otherwise.
   */
  private async _assertWithinHours(businessId: number, timezone: string, start: Date, end: Date): Promise<void> {
    const date = zonedDate(start, timezone)
    const hours = await this._availabilityRepository.findBy({ type: 'hours', businessId, weekday: weekdayOf(date) })
    const ranges = hours.map(({ opensAt, closesAt }) => ({ opening: zonedInstant(date, opensAt!, timezone), closing: zonedInstant(date, closesAt!, timezone) }))
    const starts = ranges.some(({ opening, closing }) => opening <= start && start < closing)
    const ends = ranges.some(({ opening, closing }) => opening < end && end <= closing)
    if (!starts || !ends) throw new ApiException('VALIDATION_FAILED', "A staff member's time can only be blocked within the opening hours of one day. Send dates to block whole days.")
  }

  //#endregion
}

//#region Helpers

/**
 * A minute, in milliseconds.
 */
const MINUTE = 60_000

/**
 * A day, in minutes: as a time of day, the next midnight.
 */
const DAY = 24 * 60

/**
 * The ranges of a day, those that touch made one: a service can run from one into the next.
 *
 * @param ranges The ranges, earliest first, in minutes since midnight.
 * @returns The ranges, with a gap between each.
 */
function joined(ranges: Pick<AvailabilityEntity, 'opensAt' | 'closesAt'>[]): { opensAt: number; closesAt: number }[] {
  const result: { opensAt: number; closesAt: number }[] = []
  for (const range of ranges) {
    const [opensAt, closesAt] = [range.opensAt!, range.closesAt!]
    const last = result.at(-1)
    if (last && last.closesAt >= opensAt) last.closesAt = Math.max(last.closesAt, closesAt)
    else result.push({ opensAt, closesAt })
  }
  return result
}

//#endregion
