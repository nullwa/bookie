import { Check, Column, Entity, Exclusion, Index, JoinColumn, ManyToOne } from 'typeorm'

import { BOOKING_PARTIES, BOOKING_RULES, CURRENCIES } from '@bookie/kit'
import type { Booking, BookingParty, BookingStatus, Currency } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'
import { ResourceEntity } from '@/modules/resources/entities/resource.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * {@link BookingEntity#status} in SQL, for a query where the bookings are `b`. Change both together.
 */
export const BOOKING_STATUS_SQL = `CASE
  WHEN b.cancelled_at IS NOT NULL THEN 'cancelled'
  WHEN b.came IS FALSE THEN 'no_show'
  WHEN b.came OR b.ends_at <= now() THEN 'completed'
  WHEN b.confirmed_at IS NOT NULL THEN 'confirmed'
  ELSE 'pending'
END`

/**
 * A customer's booking of a service, with someone who performs it, a resource, or both.
 * - It takes that person's time, and the break after it, unless it's cancelled or the customer didn't come:
 *   `bookings_staff_busy_until_exclusion` refuses another one then. Checked at the end of a transaction, so two bookings can swap people.
 * - Until someone takes it (`is_assigned`), it only holds the time of someone who could. 2 hours before it starts, it
 *   is theirs.
 * - When its service takes a type of resource, it takes one for some guests (`bookings_resource_busy_until_exclusion`), with
 *   or without a person: `bookings_taken_check` makes sure it has at least one of them.
 * - Its status isn't stored: it follows from `confirmed_at`, `cancelled_at`, `came` and the time. A pending one
 *   waits for the business, and keeps its time meanwhile.
 * - It outlives its business, service, staff member, resource and customer: those are kept, hidden, once
 *   deleted. Load them with `withDeleted`.
 */
@Entity('bookings')
@Check('bookings_times_check', 'starts_at < ends_at')
@Check('bookings_taken_check', '(staff_id IS NOT NULL OR resource_id IS NOT NULL) AND ((resource_id IS NULL) = (guests IS NULL))')
@Exclusion('bookings_staff_busy_until_exclusion', 'USING gist (staff_id WITH =, tstzrange(starts_at, COALESCE(busy_until, ends_at)) WITH &&) WHERE (cancelled_at IS NULL AND came IS NOT FALSE)', { deferrable: 'INITIALLY DEFERRED' })
@Exclusion('bookings_resource_busy_until_exclusion', 'USING gist (resource_id WITH =, tstzrange(starts_at, COALESCE(busy_until, ends_at)) WITH &&) WHERE (cancelled_at IS NULL AND came IS NOT FALSE)', { deferrable: 'INITIALLY DEFERRED' })
export class BookingEntity extends BaseEntity {
  //#region Properties

  /**
   * Id of the business it is at.
   */
  @Index('bookings_business_id_index')
  @Column({ type: 'integer' })
  businessId: number

  /**
   * The business it is at.
   * Not loaded unless asked for; {@link BookingEntity#to} needs it.
   */
  @ManyToOne(() => BusinessEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'business_id' })
  business: BusinessEntity

  /**
   * Id of the service booked.
   */
  @Index('bookings_service_id_index')
  @Column({ type: 'integer' })
  serviceId: number

  /**
   * The service booked.
   * Not loaded unless asked for; {@link BookingEntity#to} needs it.
   */
  @ManyToOne(() => ServiceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'service_id' })
  service: ServiceEntity

  /**
   * Id of who performs it (their place in the business), or who holds its time until someone takes it.
   * `null` when it only takes a resource.
   */
  @Index('bookings_staff_id_index')
  @Column({ type: 'integer', nullable: true })
  staffId: number | null

  /**
   * Who performs it, or `null` when it only takes a resource.
   * Not loaded unless asked for; {@link BookingEntity#to} needs it, with their account.
   */
  @ManyToOne(() => StaffEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'staff_id' })
  staff: StaffEntity | null

  /**
   * Id of the resource it takes, or `null` for none.
   */
  @Index('bookings_resource_id_index')
  @Column({ type: 'integer', nullable: true })
  resourceId: number | null

  /**
   * The resource it takes, or `null` for none.
   * Not loaded unless asked for; {@link BookingEntity#to} needs it.
   */
  @ManyToOne(() => ResourceEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'resource_id' })
  resource: ResourceEntity | null

  /**
   * How many people come, for a resource; `null` otherwise.
   */
  @Column({ type: 'integer', nullable: true })
  guests: number | null

  /**
   * Whether someone was chosen for it, took it or was given it.
   * `false` while it waits for someone: {@link BookingEntity#staffId} may then change by itself, and the
   * API shows nobody. `true` when it only takes a resource.
   */
  @Column({ type: 'boolean', default: true })
  isAssigned: boolean

  /**
   * What it costs, in the smallest unit of {@link BookingEntity#currency}: the service's price when it was booked.
   * Neither a new price nor moving the booking changes it.
   */
  @Column({ type: 'integer' })
  price: number

  /**
   * The currency of its price, one of {@link CURRENCIES}: the business's when it was booked.
   */
  @Column({ type: 'enum', enum: CURRENCIES, enumName: 'currency' })
  currency: Currency

  /**
   * Id of the customer's account, or placeholder.
   */
  @Index('bookings_customer_id_index')
  @Column({ type: 'integer' })
  customerId: number

  /**
   * The customer.
   * Not loaded unless asked for; {@link BookingEntity#to} needs it.
   */
  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer: UserEntity

  /**
   * When it starts.
   */
  @Column({ type: 'timestamptz' })
  startsAt: Date

  /**
   * When it ends: the person can be booked again from then, unless there is a break ({@link BookingEntity#busyUntil}).
   */
  @Column({ type: 'timestamptz' })
  endsAt: Date

  /**
   * When the break after it ends, and the person and the resource can be booked again. `null` without a break.
   */
  @Column({ type: 'timestamptz', nullable: true })
  busyUntil: Date | null

  /**
   * What was written for the business when booking, or `null`. Deleted with the customer's account.
   */
  @Column({ type: 'varchar', nullable: true })
  note: string | null

  /**
   * How long before the start its customer can no longer move or cancel it, in hours: the business's rule when it was booked.
   */
  @Column({ type: 'integer', default: BOOKING_RULES.changeNotice.default })
  changeNotice: number

  /**
   * When the business confirmed it, or `null` while it hasn't. One it makes is confirmed at once.
   */
  @Column({ type: 'timestamptz', nullable: true })
  confirmedAt: Date | null

  /**
   * When the business was last reminded to confirm it, or asked to if it wasn't reminded yet.
   * `null` to remind it at once: a booking made for the next 2 hours.
   */
  @Column({ type: 'timestamptz', nullable: true })
  confirmationRemindedAt: Date | null

  /**
   * When its customer was told, shortly before it starts, that the business hasn't confirmed it, or `null` if they
   * weren't. Sends that email once.
   */
  @Column({ type: 'timestamptz', nullable: true })
  unconfirmedEmailSentAt: Date | null

  /**
   * When it was cancelled, or `null`.
   */
  @Column({ type: 'timestamptz', nullable: true })
  cancelledAt: Date | null

  /**
   * Who cancelled it, one of {@link BOOKING_PARTIES}. `null` if it isn't cancelled, or was before this was kept.
   */
  @Column({ type: 'enum', enum: BOOKING_PARTIES, enumName: 'booking_party', nullable: true })
  cancelledBy: BookingParty | null

  /**
   * Why it was cancelled, or `null` if they didn't say. The customer's is deleted with their account.
   */
  @Column({ type: 'varchar', nullable: true })
  cancelReason: string | null

  /**
   * Whether the customer came: `false` for a no-show, which frees the time, `true` if the business said they did.
   * `null` while it didn't say: they are taken to have come once it's over.
   */
  @Column({ type: 'boolean', nullable: true })
  came: boolean | null

  /**
   * Whether the business chose a time it is closed: `true` keeps it out of the bookings a change of the opening hours
   * affects; `false` for any other.
   */
  @Column({ type: 'boolean', default: false })
  isOutsideHours: boolean

  /**
   * When its customer was emailed that it's confirmed, or `null` if they weren't.
   * Sends that email once. `null` for a placeholder, so whoever takes it over is emailed then.
   */
  @Column({ type: 'timestamptz', nullable: true })
  confirmationEmailSentAt: Date | null

  /**
   * When its customer was reminded of it, the day before, or `null` if they weren't. Sends that email once for each time
   * it is moved to.
   */
  @Column({ type: 'timestamptz', nullable: true })
  reminderEmailSentAt: Date | null

  //#endregion

  //#region Status

  /**
   * Where the booking is now. The same as {@link BOOKING_STATUS_SQL}.
   *
   * @returns One of `BOOKING_STATUSES`.
   */
  status(): BookingStatus {
    if (this.cancelledAt) return 'cancelled'
    if (this.came === false) return 'no_show'
    if (this.came || this.endsAt.getTime() <= Date.now()) return 'completed'
    return this.confirmedAt ? 'confirmed' : 'pending'
  }

  //#endregion

  //#region Serialization

  /**
   * The booking as the API sends it.
   * Load its business, service, staff member (with their account), resource (with its type) and customer first.
   *
   * @returns A {@link Booking}.
   */
  to(): Booking {
    const { business, service, staff, resource, customer } = this
    return {
      id: this.id,
      status: this.status(),
      startsAt: this.startsAt.toISOString(),
      endsAt: this.endsAt.toISOString(),
      confirmedAt: this.confirmedAt?.toISOString() ?? null,
      business: { id: business.id, name: business.name, phone: business.phone, address: business.address, timezone: business.timezone },
      service: { id: service.id, name: service.name },
      staff: staff && this.isAssigned ? { id: staff.id, firstName: staff.user.firstName, lastName: staff.user.lastName } : null,
      resource: resource && { id: resource.id, name: resource.name, type: resource.type.name },
      guests: this.guests,
      price: this.price,
      currency: this.currency,
      isOutsideHours: this.isOutsideHours,
      note: this.note,
      changeNotice: this.changeNotice,
      cancelledBy: this.cancelledBy,
      cancelReason: this.cancelReason,
      customer: { id: customer.id, firstName: customer.firstName, lastName: customer.lastName, phone: customer.phone },
      createdAt: this.createdAt.toISOString(),
    }
  }

  //#endregion
}
