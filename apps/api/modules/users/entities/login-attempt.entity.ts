import { Column, Entity, Unique } from 'typeorm'

import { BaseEntity } from '@/database/entities/base.entity'

/**
 * The recent password sign-ins tried on an email address, one row per address.
 * - Limits how many passwords can be guessed for one account, whatever the IP addresses they come from
 *   (see `UsersService.claimLoginAttempt`).
 * - Kept for any address, with an account or not, so the limit doesn't reveal which ones have one.
 * - In the database, so a restart or a second instance of the API doesn't reset the count.
 */
@Entity('login_attempts')
@Unique('login_attempts_email_unique', ['email'])
export class LoginAttemptEntity extends BaseEntity {
  /** #region Properties */

  /**
   * The address typed at sign-in, trimmed and lowercased by validation, unique.
   */
  @Column({ type: 'varchar' })
  email: string

  /**
   * How many sign-ins were tried since the count started.
   * A right password deletes the row.
   */
  @Column({ type: 'integer' })
  count: number

  /**
   * When the count starts again from zero.
   * Expired rows are deleted every hour (`UsersTasks`).
   */
  @Column({ type: 'timestamptz' })
  expiresAt: Date

  /** #endregion */
}
