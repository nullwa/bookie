import type { EntityManager } from 'typeorm'

import { AvailabilityEntity } from '@/modules/availability/entities/availability.entity'
import type { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import type { StaffEntity } from '@/modules/staff/entities/staff.entity'

/**
 * Opens every seeded business, and gives some of their people another schedule.
 * - Businesses: Monday to Friday 09:00 to 18:00 with an hour's break, and Saturday morning.
 * - The last person of each works Tuesday to Thursday afternoons only.
 * - Each business is closed one day in 30 days, and its second person is away for a week from tomorrow.
 *
 * @param manager The transaction to write through.
 * @param businesses The seeded businesses.
 * @param staff Everyone who works for them, owners first.
 */
export async function seedAvailabilities(manager: EntityManager, businesses: BusinessEntity[], staff: StaffEntity[]): Promise<void> {
  for (const { id: businessId } of businesses) {
    const team = staff.filter((member) => member.businessId === businessId)
    const range = (weekday: number, opensAt: number, closesAt: number, staffId: number | null = null) => manager.create(AvailabilityEntity, { type: 'hours', businessId, staffId, weekday, opensAt: opensAt * 60, closesAt: closesAt * 60 })
    await manager.save([...[1, 2, 3, 4, 5].flatMap((weekday) => [range(weekday, 9, 13), range(weekday, 14, 18)]), range(6, 9, 13), ...[2, 3, 4].map((weekday) => range(weekday, 14, 20, team.at(-1)!.id))])
    await manager.save([
      manager.create(AvailabilityEntity, { type: 'day-off', businessId, staffId: null, startsOn: daysFromNow(30), endsOn: daysFromNow(30), reason: 'Closed for works' }),
      manager.create(AvailabilityEntity, { type: 'day-off', businessId, staffId: team[1]!.id, startsOn: daysFromNow(1), endsOn: daysFromNow(7), reason: 'Holidays' }),
    ])
  }
}

//#region Helpers

/**
 * A date some days after today, in UTC.
 *
 * @param days How many days.
 * @returns The date, as `YYYY-MM-DD`.
 */
const daysFromNow = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)

//#endregion
