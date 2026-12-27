import { Column, Entity, JoinColumn, OneToOne, Unique } from 'typeorm'

import type { Business } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * A business that takes bookings.
 * - An owner has one at most (`businesses_owner_id_unique`).
 * - Deleting the owner's account deletes their business.
 * - The API answers with a {@link Business}, made by {@link BusinessEntity#to}.
 */
@Entity('businesses')
@Unique('businesses_owner_id_unique', ['ownerId'])
export class BusinessEntity extends BaseEntity {
  //#region Properties

  /**
   * Id of the user who owns the business, unique.
   */
  @Column({ type: 'integer' })
  ownerId: number

  /**
   * The user who owns the business.
   * Not loaded unless asked for.
   */
  @OneToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'owner_id' })
  owner: UserEntity

  /**
   * The name clients see.
   */
  @Column({ type: 'varchar' })
  name: string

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
      description: this.description,
      phone: this.phone,
      address: this.address,
      timezone: this.timezone,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
    }
  }

  //#endregion
}
