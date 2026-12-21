import { CreateDateColumn, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm'

/**
 * The columns every table has: an auto-incremented id and when the row was created and last updated.
 * Entities extend it: `@Entity('users') export class UserEntity extends BaseEntity { ... }`.
 * Not TypeORM's own BaseEntity (active record): repositories are injected instead.
 */
export abstract class BaseEntity {
  /** #region Properties */

  /**
   * The row's id, given by the database on insert.
   * Auto-incremented, starting at 1.
   */
  @PrimaryGeneratedColumn('increment', { type: 'integer' })
  id: number

  /**
   * When the row was inserted.
   * Set by the database, never changed after.
   */
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date

  /**
   * When the row was last saved.
   * Set by TypeORM on every `save()` or `update()`.
   */
  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date

  /** #endregion */
}
