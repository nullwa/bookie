import { Column, DeleteDateColumn, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm'

import type { BusinessRole, Staff } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'
import { BusinessEntity } from '@/modules/businesses/entities/business.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * Someone who works for a business: its owner, a manager or a staff member.
 * - The owner has a row in each of their businesses, made with it. Anyone else has one: their account
 *   belongs to the business, and removing them deletes it, which deletes the row. If they had bookings, both
 *   are kept for them only ({@link StaffEntity#deletedAt}), without anything to sign in with.
 * - Their role is on their account (`users.role`).
 */
@Entity('staff')
@Unique('staff_user_id_business_id_unique', ['userId', 'businessId'])
export class StaffEntity extends BaseEntity {
  //#region Properties

  /**
   * Id of the business they work for.
   */
  @Index('staff_business_id_index')
  @Column({ type: 'integer' })
  businessId: number

  /**
   * The business they work for.
   * Not loaded unless asked for.
   */
  @ManyToOne(() => BusinessEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'business_id' })
  business: BusinessEntity

  /**
   * Id of their account.
   */
  @Column({ type: 'integer' })
  userId: number

  /**
   * Their account.
   * Not loaded unless asked for; {@link StaffEntity#to} needs it.
   */
  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: UserEntity

  /**
   * When they were removed, or `null`. Only someone with bookings is kept, so they still show who performed them.
   * TypeORM leaves them out of everything else, unless asked with `withDeleted`.
   */
  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null

  //#endregion

  //#region Serialization

  /**
   * The person as the API sends them.
   * Load {@link StaffEntity#user} first.
   *
   * @returns A {@link Staff}: their place in the business, and who they are.
   */
  to(): Staff {
    return {
      id: this.id,
      userId: this.userId,
      businessId: this.businessId,
      email: this.user.email!,
      firstName: this.user.firstName,
      lastName: this.user.lastName,
      avatarUrl: this.user.avatarUrl,
      role: this.user.role as BusinessRole,
      isActive: this.user.isActive,
      joinedAt: this.createdAt.toISOString(),
    }
  }

  //#endregion
}
