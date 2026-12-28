import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm'

import { CURRENCIES } from '@bookie/kit'
import type { Business, Currency } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * A business that takes bookings.
 * - How many an owner can have depends on their plan (`PLAN_MAX_BUSINESSES` in `@bookie/kit`).
 * - Deleting the owner's account deletes their businesses.
 * - The API answers with a {@link Business}, made by {@link BusinessEntity#to}.
 */
@Entity('businesses')
@Unique('businesses_slug_unique', ['slug'])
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
      timezone: this.timezone,
      currency: this.currency,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
    }
  }

  //#endregion
}
