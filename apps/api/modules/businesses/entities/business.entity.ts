import { Column, DeleteDateColumn, Entity, Index, JoinColumn, ManyToOne } from 'typeorm'

import { BOOKING_RULES, CURRENCIES } from '@bookie/kit'
import type { Business, BusinessRules, BusinessSummary, Currency } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * A business that takes bookings.
 * - How many an owner can have depends on their plan (`PLAN_MAX_BUSINESSES` in `@bookie/kit`).
 * - Its owner can pause it ({@link BusinessEntity#pausedAt}); left paused, it is deleted.
 * - Deleting the owner's account deletes their businesses. One with bookings is kept, for its customers'
 *   history only ({@link BusinessEntity#deletedAt}); its slug is free again.
 * - The API answers with a {@link Business}, made by {@link BusinessEntity#to}.
 */
@Entity('businesses')
@Index('businesses_slug_unique', ['slug'], { unique: true, where: 'deleted_at IS NULL' })
export class BusinessEntity extends BaseEntity {
  //#region Properties

  /**
   * Id of the user who owns the business.
   */
  @Index('businesses_owner_id_index')
  @Column({ type: 'integer' })
  ownerId: number

  /**
   * The user who owns the business.
   * Not loaded unless asked for.
   */
  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'owner_id' })
  owner: UserEntity

  /**
   * The name clients see.
   */
  @Column({ type: 'varchar' })
  name: string

  /**
   * Unique short name, made from the first name (`salon-yasmine`) and never changed.
   * The addresses of its staff end with it, so changing it would break their sign-in.
   */
  @Column({ type: 'varchar' })
  slug: string

  /**
   * What the business does, for its clients, or `null`.
   */
  @Column({ type: 'varchar', nullable: true })
  description: string | null

  /**
   * Phone number in the international format (`+21671123456`), or `null`.
   */
  @Column({ type: 'varchar', nullable: true })
  phone: string | null

  /**
   * Postal address, on one line, or `null`.
   */
  @Column({ type: 'varchar', nullable: true })
  address: string | null

  /**
   * Address of the logo, an uploaded picture, or `null` for none.
   */
  @Column({ type: 'varchar', nullable: true })
  logoUrl: string | null

  /**
   * IANA name of the time zone the business works in, e.g. `Africa/Tunis`.
   */
  @Column({ type: 'varchar' })
  timezone: string

  /**
   * The currency its services are priced in, one of {@link CURRENCIES}.
   * It can't change once there are services: their prices are whole numbers of its smallest unit.
   */
  @Column({ type: 'enum', enum: CURRENCIES, enumName: 'currency', default: 'TND' })
  currency: Currency

  /**
   * How long before the start a client can no longer move or cancel a booking, in hours. Each booking keeps the one it
   * was made with.
   */
  @Column({ type: 'integer', default: BOOKING_RULES.changeNotice.default })
  changeNotice: number

  /**
   * How far ahead a client can book, in days.
   */
  @Column({ type: 'integer', default: BOOKING_RULES.maxDaysAhead.default })
  maxDaysAhead: number

  /**
   * How many bookings to come a client can have.
   */
  @Column({ type: 'integer', default: BOOKING_RULES.maxUpcoming.default })
  maxUpcoming: number

  /**
   * Whether what clients book is confirmed at once: `true` if so, `false` if someone of the business confirms each one.
   */
  @Column({ type: 'boolean', default: false })
  autoConfirm: boolean

  /**
   * When its owner paused it, or `null` while it's open. Paused, it is hidden from clients and they can't book. It is
   * deleted `BUSINESS_PAUSE_MAX` later.
   */
  @Column({ type: 'timestamptz', nullable: true })
  pausedAt: Date | null

  /**
   * When its owner was last emailed that it will be deleted, since it was paused, or `null` if they weren't. It is never
   * deleted before that.
   */
  @Column({ type: 'timestamptz', nullable: true })
  deletionEmailSentAt: Date | null

  /**
   * When it was deleted, or `null`. Only one with bookings is kept, so they still show its name.
   * TypeORM leaves it out of everything else, unless asked with `withDeleted`.
   */
  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null

  //#endregion

  //#region Serialization

  /**
   * The business as the API sends it.
   *
   * @returns A {@link Business}: every column, dates as ISO 8601 strings.
   */
  to(): Business {
    return {
      id: this.id,
      ownerId: this.ownerId,
      name: this.name,
      slug: this.slug,
      description: this.description,
      phone: this.phone,
      address: this.address,
      logoUrl: this.logoUrl,
      timezone: this.timezone,
      currency: this.currency,
      ...this.rules(),
      pausedAt: this.pausedAt?.toISOString() ?? null,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
    }
  }

  /**
   * What the business asks of its clients.
   *
   * @returns Its {@link BusinessRules}.
   */
  rules(): BusinessRules {
    const { changeNotice, maxDaysAhead, maxUpcoming, autoConfirm } = this
    return { changeNotice, maxDaysAhead, maxUpcoming, autoConfirm }
  }

  /**
   * The business as anyone can see it.
   *
   * @returns A {@link BusinessSummary}: nothing about its owner's account.
   */
  toSummary(): BusinessSummary {
    const { id, name, slug, description, phone, address, logoUrl, timezone, currency } = this
    return { id, name, slug, description, phone, address, logoUrl, timezone, currency }
  }

  //#endregion
}
