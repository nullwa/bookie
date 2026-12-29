import type { EntityManager } from 'typeorm'

import { weekdayOf, zonedInstant } from '@bookie/kit'

import { AvailabilityEntity } from '@/modules/availability/entities/availability.entity'
import type { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ResourceEntity } from '@/modules/resources/entities/resource.entity'
import type { StaffEntity } from '@/modules/staff/entities/staff.entity'

/**
 * Fills the calendar of every seeded business.
 * - Open Monday to Friday 09:00 to 18:00 with an hour's break, and Saturday morning. The restaurant, the last one, also
 *   on Friday and Saturday nights, until 01:00.
 * - Blocked for everyone on one day, in 30 days, and every week for the last hour of the same weekday as
 *   the next one.
 * - Blocked for its first manager for a week from tomorrow, and for its last person on the afternoon of
 *   the next weekday.
 * - Blocked for its first resource, if it has any, for a week in 20 days.
 *
 * @param manager The transaction to write through.
 * @param businesses The seeded businesses.
 * @param staff Everyone who works for them, owners first.
 */
export async function seedAvailabilities(manager: EntityManager, businesses: BusinessEntity[], staff: StaffEntity[]): Promise<void> {
  for (const { id: businessId, timezone } of businesses) {
    const team = staff.filter((member) => member.businessId === businessId)
    const open = (weekday: number, opensAt: number, closesAt: number) => manager.create(AvailabilityEntity, { type: 'hours', businessId, weekday, opensAt: opensAt * 60, closesAt: closesAt * 60 })
    const dateIn = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
    const at = (days: number, hour: number) => zonedInstant(dateIn(days), hour * 60, timezone)
    const nextWeekday = [1, 2, 3].find((days) => weekdayOf(dateIn(days)) <= 5)!
    const block = (startsAt: Date, endsAt: Date, reason: string, staffId: number | null = null, resourceId: number | null = null) => manager.create(AvailabilityEntity, { type: 'blocked', businessId, staffId, resourceId, startsAt, endsAt, reason })

    const resource = await manager.findOne(ResourceEntity, { where: { businessId }, order: { id: 'ASC' } })

    await manager.save([
      ...[1, 2, 3, 4, 5].flatMap((weekday) => [open(weekday, 9, 13), open(weekday, 14, 18)]),
      open(6, 9, 13),
      ...(businessId === businesses.at(-1)!.id ? [open(5, 19, 25), open(6, 19, 25)] : []),
      block(at(30, 0), at(31, 0), 'Closed for works'),
      manager.create(AvailabilityEntity, { type: 'blocked', businessId, staffId: null, startsAt: at(nextWeekday, 17), endsAt: at(nextWeekday, 18), weekly: true, reason: 'Team meeting' }),
      ...(resource ? [block(at(20, 0), at(27, 0), 'Under repair', null, resource.id)] : []),
      block(at(1, 0), at(8, 0), 'Holidays', team[1]!.id),
      block(at(nextWeekday, 14), at(nextWeekday, 18), 'Training', team.at(-1)!.id),
    ])
  }
}
