import { Check, Column, Entity, Exclusion, Index, JoinColumn, ManyToOne } from 'typeorm'

import type { Booking, BookingStatus } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { ServiceEntity } from '@/modules/services/entities/service.entity'
import { StaffEntity } from '@/modules/staff/entities/staff.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * A customer's booking of a service, with someone who performs it.
 * - It takes that person's time until it's cancelled: `bookings_no_overlap` refuses another one then.
 * - Its status isn't stored: it follows from `confirms_at`, `cancelled_at` and the time, so a pending
 *   booking confirms itself without any task running.
 * - It goes with its business, service, staff member or customer.
 */
@Entity('bookings')
@Check('bookings_times_check', 'starts_at < ends_at')
@Exclusion('bookings_no_overlap', "USING gist (staff_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (cancelled_at IS NULL)")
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
   * Id of who performs it (their place in the business).
   */
  @Index('bookings_staff_id_index')
  @Column({ type: 'integer' })
  staffId: number

  /**
   * Who performs it.
   * Not loaded unless asked for; {@link BookingEntity#to} needs it, with their account.
   */
  @ManyToOne(() => StaffEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'staff_id' })
  staff: StaffEntity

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
   * When it ends: the person can be booked again from then.
   */
  @Column({ type: 'timestamptz' })
  endsAt: Date

  /**
   * When it confirms itself, or when the business confirmed it.
   */
  @Column({ type: 'timestamptz' })
  confirmsAt: Date

  /**
   * When it was cancelled, or `null`.
   */
  @Column({ type: 'timestamptz', nullable: true })
  cancelledAt: Date | null

  /**
   * When its customer was emailed that it's confirmed, or `null` if they weren't.
   * Sends that email once. `null` for a placeholder, so whoever takes it over is emailed then.
   */
  @Column({ type: 'timestamptz', nullable: true })
  confirmationEmailSentAt: Date | null

  //#endregion

  //#region Status

  /**
   * Where the booking is now.
   *
   * @returns One of `BOOKING_STATUSES`.
   */
  status(): BookingStatus {
    if (this.cancelledAt) return 'cancelled'
    return this.confirmsAt.getTime() <= Date.now() ? 'confirmed' : 'pending'
  }

  //#endregion

  //#region Serialization

  /**
   * The booking as the API sends it.
   * Load its business, service, staff member (with their account) and customer first.
   *
   * @returns A {@link Booking}.
   */
  to(): Booking {
    const { business, service, staff, customer } = this
    return {
      id: this.id,
      status: this.status(),
      startsAt: this.startsAt.toISOString(),
      endsAt: this.endsAt.toISOString(),
      confirmsAt: this.confirmsAt.toISOString(),
      business: { id: business.id, name: business.name, timezone: business.timezone },
      service: { id: service.id, name: service.name },
      staff: { id: staff.id, firstName: staff.user.firstName, lastName: staff.user.lastName },
      customer: { id: customer.id, firstName: customer.firstName, lastName: customer.lastName, phone: customer.phone },
      createdAt: this.createdAt.toISOString(),
    }
  }

  //#endregion
}
