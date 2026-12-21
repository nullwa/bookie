import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm'

import { BaseEntity } from '@/database/entities/base.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * A device a user is signed in on: one row per sign-in, kept while its refresh tokens are swapped in time.
 * - Its refresh tokens (`user_tokens`) belong to it, and each access token names it (`sid`), so
 *   deleting it signs the device out at once.
 * - Deleting the user deletes their sessions, and deleting a session deletes its tokens.
 */
@Entity('user_sessions')
export class UserSessionEntity extends BaseEntity {
  /** #region Properties */

  /**
   * Id of the signed-in user.
   */
  @Column({ type: 'integer' })
  userId: number

  /**
   * The signed-in user.
   * Not loaded unless asked for.
   */
  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: UserEntity

  /**
   * The `User-Agent` header of the last sign-in or refresh, cut to 512 characters, or `null`.
   */
  @Column({ type: 'varchar', nullable: true })
  userAgent: string | null

  /**
   * The client's IP address at the last sign-in or refresh, or `null`.
   */
  @Column({ type: 'varchar', nullable: true })
  ip: string | null

  /**
   * When the session was last used to get tokens (sign-in or refresh).
   */
  @Column({ type: 'timestamptz' })
  lastUsedAt: Date

  /**
   * When its latest refresh token expires: past it, the session is over.
   * Expired sessions are deleted every hour (`UsersTasks`).
   */
  @Column({ type: 'timestamptz' })
  expiresAt: Date

  /** #endregion */
}
