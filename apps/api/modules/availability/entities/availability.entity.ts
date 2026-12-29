import { Check, Column, Entity, ForeignKey, Index } from 'typeorm'

import { AVAILABILITY_TYPES, timeOfDay } from '@bookie/kit'
import type { AvailabilityType, BlockedTime, Booking, OpeningRange } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ResourceEntity } from '@/modules/resources/entities/resource.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'

/**
 * A part of a business's calendar: a stretch of time open each week, or a time nobody can book.
 * - The columns of the other type are `null`; `availabilities_type_check` makes sure its own are set,
 *   and that a blocked time is for a person or a resource, never both.
 * - Weekly hours are in the business's time zone: 09:00 stays 09:00 all year. Blocked times are instants.
 * - Bookings aren't here: they make their staff member busy on their own.
 */
@Entity('availabilities')
@Check(
  'availabilities_type_check',
  "(type = 'hours' AND staff_id IS NULL AND resource_id IS NULL AND weekday IS NOT NULL AND opens_at IS NOT NULL AND closes_at IS NOT NULL) OR (type = 'blocked' AND (staff_id IS NULL OR resource_id IS NULL) AND starts_at IS NOT NULL AND ends_at IS NOT NULL AND starts_at < ends_at)"
)
export class AvailabilityEntity extends BaseEntity {
  //#region Properties

  /**
   * What the row says, one of {@link AVAILABILITY_TYPES}.
   */
  @Column({ type: 'enum', enum: AVAILABILITY_TYPES, enumName: 'availability_type' })
  type: AvailabilityType

  /**
   * Id of the business whose calendar it is.
   * Deleting the business deletes the row.
   */
  @Index('availabilities_business_id_index')
  @ForeignKey(() => BusinessEntity, { onDelete: 'CASCADE' })
  @Column({ type: 'integer' })
  businessId: number

  //#endregion

  //#region Opening hours

  /**
   * The day, from `1` (Monday) to `7` (Sunday).
   */
  @Column({ type: 'integer', nullable: true })
  weekday: number | null

  /**
   * When it opens, in minutes since midnight.
   */
  @Column({ type: 'integer', nullable: true })
  opensAt: number | null

  /**
   * When it closes, in minutes since the midnight before it opens; `1440` is the next midnight, more is the next day.
   */
  @Column({ type: 'integer', nullable: true })
  closesAt: number | null

  //#endregion

  //#region Blocked time

  /**
   * Who can't be booked then (their place in the business), or `null` for a resource or the whole business.
   * An owner can't be booked in their other businesses either. Deleting the person deletes the row.
   */
  @Index('availabilities_staff_id_index')
  @ForeignKey(() => StaffEntity, { onDelete: 'CASCADE' })
  @Column({ type: 'integer', nullable: true })
  staffId: number | null

  /**
   * Which resource can't be booked then, or `null` for a person or the whole business.
   * Deleting the resource deletes the row.
   */
  @Index('availabilities_resource_id_index')
  @ForeignKey(() => ResourceEntity, { onDelete: 'CASCADE' })
  @Column({ type: 'integer', nullable: true })
  resourceId: number | null

  /**
   * When it starts.
   */
  @Column({ type: 'timestamptz', nullable: true })
  startsAt: Date | null

  /**
   * When it ends: bookings can start again from then.
   */
  @Column({ type: 'timestamptz', nullable: true })
  endsAt: Date | null

  /**
   * Whether it comes back every week, at the same time in the business's time zone. `startsAt` and
   * `endsAt` are then the first time.
   */
  @Column({ type: 'boolean', default: false })
  weekly: boolean

  /**
   * Why, for the people of the business, or `null`.
   */
  @Column({ type: 'varchar', nullable: true })
  reason: string | null

  //#endregion

  //#region Serialization

  /**
   * An `hours` row as the API sends it.
   *
   * @returns An {@link OpeningRange}, with times as `HH:MM`.
   */
  toRange(): OpeningRange {
    const closesAt = this.closesAt! > 1440 ? this.closesAt! - 1440 : this.closesAt!
    return { weekday: this.weekday!, opensAt: timeOfDay(this.opensAt!), closesAt: timeOfDay(closesAt) }
  }

  /**
   * A `blocked` row as the API sends it.
   *
   * @param bookings The bookings to come during it.
   * @returns A {@link BlockedTime}.
   */
  toBlockedTime(bookings: Booking[]): BlockedTime {
    return { id: this.id, businessId: this.businessId, staffId: this.staffId, resourceId: this.resourceId, startsAt: this.startsAt!.toISOString(), endsAt: this.endsAt!.toISOString(), weekly: this.weekly, reason: this.reason, bookings, createdAt: this.createdAt.toISOString() }
  }

  //#endregion
}
