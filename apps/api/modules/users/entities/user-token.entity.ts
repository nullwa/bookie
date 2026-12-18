import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm'

import { BaseEntity } from '@/database/entities/base.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * A refresh token given at login. Only its SHA-256 hash is stored, so a database leak gives no usable
 * token. A user has one row per device they signed in on; deleting the user deletes their tokens.
 * A used token keeps its row (with `usedAt`) until it expires, so a second use is recognised as a
 * theft (see UsersService.consumeToken).
 */
@Entity('user_tokens')
@Unique('user_tokens_token_hash_unique', ['tokenHash'])
export class UserTokenEntity extends BaseEntity {
  /** #region Properties */

  @Column({ type: 'integer' })
  userId: number

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: UserEntity

  @Column({ type: 'varchar' })
  tokenHash: string

  @Column({ type: 'timestamptz' })
  expiresAt: Date

  @Column({ type: 'timestamptz', nullable: true })
  usedAt: Date | null

  /** #endregion */
}
