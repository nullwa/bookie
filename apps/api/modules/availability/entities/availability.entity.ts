import { Check, Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm'

import { AVAILABILITY_TYPES, timeOfDay } from '@bookie/kit'
import type { DayOff, OpeningRange, AvailabilityType } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'

/**
 * A part of the schedule of a business, or of someone who works there: weekly hours, or days off.
 * - The columns of the other type are `null`; `availabilities_type_check` makes sure its own are set.
 * - Someone with any `hours` row follows their own week; without one, the business's.
 * - Times and dates are in the business's time zone: 09:00 stays 09:00 all year.
 */
@Entity('availabilities')
@Check('availabilities_type_check', "(type = 'hours' AND weekday IS NOT NULL AND opens_at IS NOT NULL AND closes_at IS NOT NULL) OR (type = 'day-off' AND starts_on IS NOT NULL AND ends_on IS NOT NULL)")
export class AvailabilityEntity extends BaseEntity {
  //#region Properties

  /**
   * What the row says, one of {@link AVAILABILITY_TYPES}.
   */
  @Column({ type: 'enum', enum: AVAILABILITY_TYPES, enumName: 'availability_type' })
  type: AvailabilityType

  /**
   * Id of the business.
   */
  @Index('availabilities_business_id_index')
  @Column({ type: 'integer' })
  businessId: number

  /**
   * The business.
   * Not loaded unless asked for.
   */
  @ManyToOne(() => BusinessEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'business_id' })
  business: BusinessEntity

  /**
   * Whose schedule it is (their place in the business), or `null` for the business itself.
   */
  @Index('availabilities_staff_id_index')
  @Column({ type: 'integer', nullable: true })
  staffId: number | null

  /**
   * The person, or `null` for the business itself.
   * Not loaded unless asked for.
   */
  @ManyToOne(() => StaffEntity, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'staff_id' })
  staff: StaffEntity | null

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
   * When it closes, in minutes since midnight; `1440` is the next midnight.
   */
  @Column({ type: 'integer', nullable: true })
  closesAt: number | null

  //#endregion

  //#region Days off

  /**
   * The first day off, as `YYYY-MM-DD`.
   */
  @Column({ type: 'date', nullable: true })
  startsOn: string | null

  /**
   * The last day off, as `YYYY-MM-DD`; the first one again for a single day.
   */
  @Column({ type: 'date', nullable: true })
  endsOn: string | null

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
    return { weekday: this.weekday!, opensAt: timeOfDay(this.opensAt!), closesAt: timeOfDay(this.closesAt!) }
  }

  /**
   * A `day-off` row as the API sends it.
   *
   * @returns A {@link DayOff}.
   */
  toDayOff(): DayOff {
    return { id: this.id, businessId: this.businessId, staffId: this.staffId, startsOn: this.startsOn!, endsOn: this.endsOn!, reason: this.reason, createdAt: this.createdAt.toISOString() }
  }

  //#endregion
}
