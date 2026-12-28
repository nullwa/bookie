import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { IsNull, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm'

import { SLOT_STEP, minutesOf, weekdayOf, zonedInstant } from '@bookie/kit'
import type { AuthUser, Availability, CreateDayOffDto, DayOff, FindAvailabilityDto, OpeningHours, SetOpeningHoursDto } from '@bookie/kit'

import { ApiException } from '@/common/exceptions/api.exception'
import { AvailabilityEntity } from '@/modules/availability/entities/availability.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffService } from '@/modules/staff/staff.service'

/**
 * When businesses are open and their staff work (`availabilities`), and when services can be booked.
 * The weekly hours and the days off are stored; the free times are worked out from them. Someone without
 * hours of their own follows the business's.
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
   * Someone is free during their hours (the business's unless they have their own), when neither they nor
   * the business is off and their account is active. The whole service must fit before closing. Times that
   * have passed are left out.
   *
   * @param me The signed-in user, of any role.
   * @param dto The service, the date and maybe the person, already validated by `findAvailabilitySchema`.
   * @returns The times, every {@link SLOT_STEP} minutes from each opening; none on a closed day.
   * @throws ApiException `NOT_FOUND` (404) if there is no such service, it is hidden and the user isn't
   * part of its business, or `staffId` doesn't perform it.
   */
  async find(me: AuthUser, { serviceId, date, staffId }: FindAvailabilityDto): Promise<Availability> {
    const service = await this._availabilityRepository.manager.findOne(ServiceEntity, { where: { id: serviceId }, relations: { business: true, staff: { user: true } } })
    if (!service || !(service.isActive || (await this._staffService.findBusinessOrNull(me, service.businessId)))) throw new ApiException('NOT_FOUND', 'This service does not exist.')
    if (staffId !== undefined && !service.staff.some(({ id }) => id === staffId)) throw new ApiException('NOT_FOUND', 'This staff member does not perform this service.')

    const { businessId, business, duration } = service
    const [hours, daysOff] = await Promise.all([
      this._availabilityRepository.find({ where: { type: 'hours', businessId }, order: { opensAt: 'ASC' } }),
      this._availabilityRepository.findBy({ type: 'day-off', businessId, startsOn: LessThanOrEqual(date), endsOn: MoreThanOrEqual(date) }),
    ])
    const isOff = (id: number | null) => daysOff.some((dayOff) => dayOff.staffId === id)
    const performers = isOff(null) ? [] : service.staff.filter(({ id, user }) => user.isActive && !isOff(id) && (staffId === undefined || id === staffId))

    // By start time, so people with different hours share the times they have in common.
    const free = new Map<number, number[]>()
    for (const { id } of performers) {
      const own = hours.filter((range) => range.staffId === id)
      const week = own.length ? own : hours.filter((range) => range.staffId === null)
      for (const { opensAt, closesAt } of joined(week.filter(({ weekday }) => weekday === weekdayOf(date)))) {
        const closing = zonedInstant(date, closesAt, business.timezone).getTime()
        for (let start = zonedInstant(date, opensAt, business.timezone).getTime(); start + duration * MINUTE <= closing; start += SLOT_STEP * MINUTE) {
          if (start > Date.now()) free.set(start, [...(free.get(start) ?? []), id])
        }
      }
    }

    const slots = [...free]
      .sort(([a], [b]) => a - b)
      .map(([start, staffIds]) => ({ startsAt: new Date(start).toISOString(), endsAt: new Date(start + duration * MINUTE).toISOString(), staffIds: staffIds.sort((a, b) => a - b) }))
    return { serviceId, date, timezone: business.timezone, slots }
  }

  //#endregion

  //#region Opening hours

  /**
   * The week of a business, or of someone who works there.
   *
   * @param me The signed-in user, someone of the business.
   * @param dto The business, and the person if any.
   * @returns The week, from Monday; the business's, `inherited`, for someone without their own.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business or person in it, or the user
   * isn't part of the business.
   */
  async readHours(me: AuthUser, { businessId, staffId = null }: { businessId: number; staffId?: number | null }): Promise<OpeningHours> {
    await this._staffService.findBusiness(me, businessId)
    if (staffId !== null) await this._staffService.assertWorksFor(businessId, staffId)

    const own = await this._findHours(businessId, staffId)
    const inherited = staffId !== null && !own.length
    const hours = inherited ? await this._findHours(businessId, null) : own
    return { businessId, staffId, inherited, hours: hours.map((range) => range.toRange()) }
  }

  /**
   * Replaces the week of a business, or of someone who works there.
   * Locks the business, so two weeks saved together don't mix.
   *
   * @param me The signed-in user, someone of the business.
   * @param dto The whole week, already validated by `setOpeningHoursSchema`.
   * @returns The week as it is now.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business or person in it, or the user
   * isn't part of the business.
   */
  async setHours(me: AuthUser, { businessId, staffId, hours }: SetOpeningHoursDto): Promise<OpeningHours> {
    await this._staffService.findBusiness(me, businessId)
    if (staffId !== null) await this._staffService.assertWorksFor(businessId, staffId)

    await this._availabilityRepository.manager.transaction(async (manager) => {
      await manager.findOne(BusinessEntity, { where: { id: businessId }, lock: { mode: 'pessimistic_write' } })
      await manager.delete(AvailabilityEntity, { type: 'hours', businessId, staffId: staffId ?? IsNull() })
      await manager.save(hours.map(({ weekday, opensAt, closesAt }) => manager.create(AvailabilityEntity, { type: 'hours', businessId, staffId, weekday, opensAt: minutesOf(opensAt), closesAt: minutesOf(closesAt) })))
    })
    return this.readHours(me, { businessId, staffId })
  }

  //#endregion

  //#region Days off

  /**
   * Adds days off, for a business or for someone who works there.
   *
   * @param me The signed-in user, someone of the business.
   * @param dto The days off, already validated by `createDayOffSchema`.
   * @returns The days off.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business or person in it, or the user
   * isn't part of the business.
   */
  async createDayOff(me: AuthUser, { businessId, staffId, startsOn, endsOn, reason }: CreateDayOffDto): Promise<DayOff> {
    await this._staffService.findBusiness(me, businessId)
    if (staffId !== null) await this._staffService.assertWorksFor(businessId, staffId)
    return (await this._availabilityRepository.save(this._availabilityRepository.create({ type: 'day-off', businessId, staffId, startsOn, endsOn, reason }))).toDayOff()
  }

  /**
   * Lists the days off of a business and of its staff, by date, past ones included.
   *
   * @param me The signed-in user, someone of the business.
   * @param businessId The business's id.
   * @returns The days off, empty if there is none.
   * @throws ApiException `NOT_FOUND` (404) if there is no such business, or the user isn't part of it.
   */
  async listDaysOff(me: AuthUser, businessId: number): Promise<DayOff[]> {
    await this._staffService.findBusiness(me, businessId)
    const daysOff = await this._availabilityRepository.find({ where: { type: 'day-off', businessId }, order: { startsOn: 'ASC', id: 'ASC' } })
    return daysOff.map((dayOff) => dayOff.toDayOff())
  }

  /**
   * Deletes days off: they are worked again.
   * Those of another business answer exactly as an id that doesn't exist, so ids tell nothing.
   *
   * @param me The signed-in user, someone of the business.
   * @param id The id of the days off.
   * @throws ApiException `NOT_FOUND` (404) if there are none, or the user isn't part of their business.
   */
  async removeDayOff(me: AuthUser, id: number): Promise<void> {
    const dayOff = await this._availabilityRepository.findOneBy({ id, type: 'day-off' })
    if (!dayOff || !(await this._staffService.findBusinessOrNull(me, dayOff.businessId))) throw new ApiException('NOT_FOUND', 'These days off do not exist.')
    await this._availabilityRepository.delete({ id })
  }

  //#endregion

  //#region Helpers

  /**
   * The ranges saved for a business, or for someone who works there.
   *
   * @param businessId The business's id.
   * @param staffId The person's place in it, or `null` for the business itself.
   * @returns The ranges, from Monday, earliest first.
   */
  private _findHours(businessId: number, staffId: number | null): Promise<AvailabilityEntity[]> {
    return this._availabilityRepository.find({ where: { type: 'hours', businessId, staffId: staffId ?? IsNull() }, order: { weekday: 'ASC', opensAt: 'ASC' } })
  }

  //#endregion
}

//#region Helpers

/**
 * A minute, in milliseconds.
 */
const MINUTE = 60_000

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
