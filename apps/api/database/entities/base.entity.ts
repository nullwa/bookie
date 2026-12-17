import { CreateDateColumn, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm'

/**
 * The columns every table has: an auto-incremented id and when the row was created and last updated.
 * Entities extend it: `@Entity('users') export class UserEntity extends BaseEntity { ... }`.
 * Not TypeORM's own BaseEntity (active record): repositories are injected instead.
 */
export abstract class BaseEntity {
  @PrimaryGeneratedColumn('increment', { type: 'integer' })
  id: number

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date
}
