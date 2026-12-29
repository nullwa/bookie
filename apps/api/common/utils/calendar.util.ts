import { Equal, In, IsNull, LessThan, MoreThan, Not, Or } from 'typeorm'
import type { EntityManager, FindOptionsWhere } from 'typeorm'

import { zonedShift } from '@bookie/kit'
import type { BookingMove, Period } from '@bookie/kit'

import { AvailabilityEntity } from '@/modules/availability/entities/availability.entity'
import { BookingEntity } from '@/modules/bookings/entities/booking.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'
import { ResourceEntity } from '@/modules/resources/entities/resource.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * Who is busy in a business during a period: its blocked times, and the bookings of its people and resources.
 * A booking nobody has taken yet still holds the time of someone who could, so there is always somebody
 * for it. That time isn't lost: the booking is moved to someone else when the person is needed.
 *
 * Read it in a transaction that called {@link lockTeam} to change anything.
 */
export class Calendar {
  /**
   * Keeps what {@link Calendar.load} read.
   *
   * @param team Everyone who works for the business, with their accounts.
   * @param _resources Its resources, the smallest first.
   * @param _blocks The times blocked: for one person, by account and in other businesses too, for one resource, or
   * for everyone.
   * @param _bookings The bookings of the team, in other businesses too, with their staff member, and
   * those of the resources.
   * @param _performers Who performs the services of the bookings nobody has taken.
   */
  private constructor(
    readonly team: StaffEntity[],
    private readonly _resources: ResourceEntity[],
    private readonly _blocks: (Period & { userId: number | null; resourceId: number | null })[],
    private readonly _bookings: BookingEntity[],
    private readonly _performers: Map<number, Set<number>>
  ) {}

  //#region Reading

  /**
   * Reads the calendar of a business during a period.
   * And two days around it: a booking that must move may start before the period, or end after, and has a break.
   *
   * @param manager The transaction, or the default manager.
   * @param businessId The business's id.
   * @param start When the period starts.
   * @param end When it ends.
   * @returns The calendar.
   */
  static async load(manager: EntityManager, businessId: number, start: Date, end: Date): Promise<Calendar> {
    // A service lasts a day at most, and its break a few hours.
    const [from, to] = [new Date(start.getTime() - 2 * DAY), new Date(end.getTime() + 2 * DAY)]
    // One after the other: a transaction has a single connection.
    const team = await manager.find(StaffEntity, { where: { businessId }, relations: { user: true }, order: { id: 'ASC' } })
    const resources = await manager.find(ResourceEntity, { where: { businessId }, order: { capacity: 'ASC', id: 'ASC' } })
    const { timezone } = await manager.findOneByOrFail(BusinessEntity, { id: businessId })
    // Someone away is away everywhere: an owner's own time counts from all of their businesses.
    const places = new Map((await manager.find(StaffEntity, { where: { userId: In(team.map(({ userId }) => userId)) }, relations: { business: true } })).map((place) => [place.id, place]))
    const blocked = await manager.findBy(
      AvailabilityEntity,
      [{ businessId, staffId: IsNull() }, { staffId: In([...places.keys()]) }].flatMap((whose) => [
        { type: 'blocked' as const, ...whose, weekly: false, startsAt: LessThan(to), endsAt: MoreThan(from) },
        { type: 'blocked' as const, ...whose, weekly: true, startsAt: LessThan(to) },
      ])
    )
    const during = { cancelledAt: IsNull(), came: Or(IsNull(), Equal(true)), startsAt: LessThan(to), endsAt: MoreThan(from) }
    const bookings = await manager.find(BookingEntity, {
      where: [{ staff: { userId: In(team.map(({ userId }) => userId)) }, ...during }, { businessId, resourceId: Not(IsNull()), ...during }],
      relations: { staff: true },
    })
    const untaken = bookings.filter(({ isAssigned }) => !isAssigned).map(({ serviceId }) => serviceId)
    const services = untaken.length ? await manager.find(ServiceEntity, { where: { id: In(untaken) }, relations: { staff: true } }) : []

    return new Calendar(
      team,
      resources,
      blocked.flatMap((block) => {
        const place = block.staffId === null ? undefined : places.get(block.staffId)
        return occurrencesOf(block, place?.business.timezone ?? timezone, from, to).map((period) => ({ ...period, userId: place?.userId ?? null, resourceId: block.resourceId }))
      }),
      bookings,
      new Map(services.map(({ id, staff }) => [id, new Set(staff.map((member) => member.id))]))
    )
  }

  /**
   * Whether someone has nothing at all during a period.
   *
   * @param member The person, from {@link Calendar#team}.
   * @param period The period, within the one read.
   * @param exceptBookingId A booking that counts as free, e.g. the one being moved.
   * @returns `true` if their account is active, with nothing booked or blocked then; `false` otherwise.
   */
  isFree(member: StaffEntity, period: Period, exceptBookingId?: number): boolean {
    return this._isWorking(member, period) && !this._bookingsOf(member, period, exceptBookingId).length
  }

  /**
   * What must move for someone to be booked during a period.
   * Only bookings nobody has taken can, each to someone else who performs its service and is free.
   *
   * @param member The person, from {@link Calendar#team}.
   * @param period The period, within the one read.
   * @param exceptBookingId A booking that counts as free, e.g. the one being moved.
   * @returns The bookings to move and to whom, none if the person is free; `null` if they can't be booked.
   */
  movesFor(member: StaffEntity, period: Period, exceptBookingId?: number): BookingMove[] | null {
    if (!this._isWorking(member, period)) return null
    const moves: BookingMove[] = []
    for (const booking of this._bookingsOf(member, period, exceptBookingId)) {
      const substitute = this.substituteFor(booking, exceptBookingId)
      if (!substitute) return null
      moves.push({ bookingId: booking.id, staffId: substitute.id })
    }
    return moves
  }

  /**
   * Whether the person holding a booking nobody has taken still can.
   *
   * @param booking The booking.
   * @returns `true` if they perform its service and have nothing else then; `false` otherwise.
   */
  isHeld(booking: BookingEntity): boolean {
    const holder = this.team.find(({ id }) => id === booking.staffId)
    return Boolean(holder && this._performers.get(booking.serviceId)?.has(holder.id) && this.isFree(holder, booking, booking.id))
  }

  /**
   * Someone else who could hold a booking nobody has taken.
   *
   * @param booking The booking.
   * @param exceptBookingId A booking that counts as free, e.g. the one being moved.
   * @returns The person, or `undefined` if there is nobody, someone took it, or it's another business's.
   */
  substituteFor(booking: BookingEntity, exceptBookingId?: number): StaffEntity | undefined {
    if (booking.isAssigned) return undefined
    return this.team.find((member) => member.id !== booking.staffId && this._performers.get(booking.serviceId)?.has(member.id) && this.isFree(member, booking, exceptBookingId))
  }

  /**
   * The resources of a type free during a period, for a number of guests.
   *
   * @param typeId The type.
   * @param guests How many people come.
   * @param period The period, within the one read.
   * @param exceptBookingId A booking that counts as free, e.g. the one being moved.
   * @returns The resources big enough, the smallest first, without those blocked; none while the business is blocked.
   */
  resourcesFor(typeId: number, guests: number, period: Period, exceptBookingId?: number): ResourceEntity[] {
    const isBlocked = (resource: ResourceEntity) => this._blocks.some((block) => block.userId === null && (block.resourceId === null || block.resourceId === resource.id) && overlap(block, period))
    return this._resources.filter((resource) => resource.typeId === typeId && resource.capacity >= guests && !isBlocked(resource) && !this._bookings.some((booking) => booking.resourceId === resource.id && booking.id !== exceptBookingId && overlap(withBreak(booking), withBreak(period))))
  }

  //#endregion

  //#region Helpers

  /**
   * Whether someone works during a period, booked or not.
   *
   * @param member The person.
   * @param period The period.
   * @returns `true` if their account is active and nothing is blocked for them or for everyone; `false` otherwise.
   */
  private _isWorking(member: StaffEntity, period: Period): boolean {
    return member.user.isActive && !this._blocks.some((block) => block.resourceId === null && (block.userId === null || block.userId === member.userId) && overlap(block, period))
  }

  /**
   * Someone's bookings during a period, in all of their businesses, with the break after each.
   *
   * @param member The person.
   * @param period The period.
   * @param exceptBookingId A booking to leave out.
   * @returns The bookings.
   */
  private _bookingsOf(member: StaffEntity, period: Period, exceptBookingId?: number): BookingEntity[] {
    return this._bookings.filter((booking) => booking.staff?.userId === member.userId && booking.id !== exceptBookingId && overlap(withBreak(booking), withBreak(period)))
  }

  //#endregion
}

//#region Changes

/**
 * Keeps anyone else from changing the calendar of some businesses until the transaction ends.
 * Locks the accounts of their people (its owner at least), not their places: an owner has one in each business, but one
 * calendar. Call it once, before locking a booking, so two transactions never wait for each other.
 *
 * @param manager The transaction.
 * @param businessIds The ids of the businesses.
 */
export async function lockTeam(manager: EntityManager, ...businessIds: number[]): Promise<void> {
  const team = await manager.findBy(StaffEntity, { businessId: In(businessIds) })
  await manager.find(UserEntity, { select: { id: true }, where: { id: In(team.map(({ userId }) => userId)) }, order: { id: 'ASC' }, lock: { mode: 'for_no_key_update' } })
}

/**
 * Gives the bookings nobody has taken, held by someone who can't come anymore, to someone who can.
 * After a time is blocked, an account deactivated, or a service given to other people. Those nobody else can hold stay as they are.
 *
 * @param manager The transaction, which called {@link lockTeam}.
 * @param businessId The business's id.
 */
export async function moveUntaken(manager: EntityManager, businessId: number): Promise<void> {
  const bookings = await manager.find(BookingEntity, { where: { businessId, isAssigned: false, cancelledAt: IsNull(), startsAt: MoreThan(new Date()) }, order: { startsAt: 'ASC', id: 'ASC' } })
  for (const booking of bookings) {
    const calendar = await Calendar.load(manager, businessId, booking.startsAt, booking.endsAt)
    if (calendar.isHeld(booking)) continue
    const substitute = calendar.substituteFor(booking)
    if (substitute) await applyMoves(manager, [{ bookingId: booking.id, staffId: substitute.id }])
  }
}

/**
 * Moves bookings nobody has taken to the people who hold them from now on.
 *
 * @param manager The transaction, which called {@link lockTeam}.
 * @param moves The moves, from {@link Calendar#movesFor}.
 */
export async function applyMoves(manager: EntityManager, moves: BookingMove[]): Promise<void> {
  for (const { bookingId, staffId } of moves) await manager.update(BookingEntity, { id: bookingId, isAssigned: false }, { staffId })
}

//#endregion

//#region Bookings to come

/**
 * The bookings that haven't started and aren't cancelled, with all {@link BookingEntity#to} needs.
 * To show the business those a change affects.
 *
 * @param manager The transaction, or the default manager.
 * @param where Which ones: any of these.
 * @returns The bookings, by date.
 */
export function bookingsToCome(manager: EntityManager, ...where: FindOptionsWhere<BookingEntity>[]): Promise<BookingEntity[]> {
  return manager.find(BookingEntity, {
    where: where.map((which) => ({ ...which, cancelledAt: IsNull(), startsAt: MoreThan(new Date()) })),
    relations: { business: true, service: true, staff: { user: true }, resource: { type: true }, customer: true },
    order: { startsAt: 'ASC', id: 'ASC' },
  })
}

//#endregion

//#region Helpers

/**
 * A day, in milliseconds.
 */
const DAY = 24 * 60 * 60 * 1000

/**
 * A week, in milliseconds.
 */
const WEEK = 7 * DAY

/**
 * Whether two periods share some time. Touching isn't enough.
 *
 * @param a One.
 * @param b The other.
 * @returns `true` if they do, `false` if one ends before the other starts, or as it does.
 */
const overlap = (a: Period, b: Period): boolean => a.startsAt < b.endsAt && a.endsAt > b.startsAt

/**
 * A booked time and the break after it. Two bookings must not share any of it; a blocked time or the closing may.
 *
 * @param period The time.
 * @returns The time until the person and the resource are free again.
 */
const withBreak = ({ startsAt, endsAt, busyUntil }: Period): Period => ({ startsAt, endsAt: busyUntil ?? endsAt })

/**
 * When a blocked time falls during a period: once, or every week from its start.
 * A weekly one keeps its hour in the business's time zone, when the clocks change too.
 *
 * @param block The blocked time.
 * @param timezone The business's time zone.
 * @param from When the period starts.
 * @param to When it ends.
 * @returns The times it overlaps the period, earliest first.
 */
export function occurrencesOf(block: AvailabilityEntity, timezone: string, from: Date, to: Date): Period[] {
  const [startsAt, endsAt] = [block.startsAt!, block.endsAt!]
  if (!block.weekly) return [{ startsAt, endsAt }].filter((period) => overlap(period, { startsAt: from, endsAt: to }))

  const periods: Period[] = []
  // It lasts a week at most, so the one before may still be running.
  for (let week = Math.max(0, Math.floor((from.getTime() - startsAt.getTime()) / WEEK) - 1); ; week++) {
    const period = { startsAt: zonedShift(startsAt, week * 7, timezone), endsAt: zonedShift(endsAt, week * 7, timezone) }
    if (period.startsAt >= to) return periods
    if (period.endsAt > from) periods.push(period)
  }
}

//#endregion
