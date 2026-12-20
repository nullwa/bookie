import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm'

import { BaseEntity } from '@/database/entities/base.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * A refresh token given at sign-in or refresh, one row per token.
 * - Only its SHA-256 hash is stored, so a database leak gives no usable token.
 * - A user has one live row per device they signed in on; deleting the user deletes their tokens.
 * - A used token keeps its row (with `usedAt`) until it expires, so a second use is recognised as a
 *   theft (see `UsersService.consumeToken`).
 */
@Entity('user_tokens')
@Unique('user_tokens_token_hash_unique', ['tokenHash'])
export class UserTokenEntity extends BaseEntity {
  /** #region Properties */

  /**
   * Id of the user the token was given to.
   */
  @Column({ type: 'integer' })
  userId: number

  /**
   * The user the token was given to.
   * Not loaded unless asked for.
   */
  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: UserEntity

  /**
   * SHA-256 of the token in hex (`hashToken`), unique.
   * Tokens are looked up by it.
   */
  @Column({ type: 'varchar' })
  tokenHash: string

  /**
   * When the token expires, the same as its `exp` claim.
   * Expired rows are cleared when the user gets a new token.
   */
  @Column({ type: 'timestamptz' })
  expiresAt: Date

  /**
   * When the token was swapped for a new pair, or `null` while it's unused.
   */
  @Column({ type: 'timestamptz', nullable: true })
  usedAt: Date | null

  /** #endregion */
}
