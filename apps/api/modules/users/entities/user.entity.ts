import { BeforeInsert, BeforeUpdate, Column, Entity, Unique } from 'typeorm'

import { ROLE_ABILITIES, USER_ROLES } from '@bookie/kit'
import type { Ability, User, UserRole } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'

/**
 * Accounts of every kind: admin, business members (owner, manager, staff) and clients.
 * Column types are always given: TypeORM can't read `string | null` from decorator metadata.
 * Never sent as is: the API answers with a `User` (see `to()` below).
 */
@Entity('users')
@Unique('users_email_unique', ['email'])
@Unique('users_google_id_unique', ['googleId'])
export class UserEntity extends BaseEntity {
  /** #region Properties */

  @Column({ type: 'varchar' })
  email: string

  @Column({ type: 'varchar', nullable: true, select: false })
  password: string | null

  @Column({ type: 'varchar' })
  firstName: string

  @Column({ type: 'varchar' })
  lastName: string

  @Column({ type: 'enum', enum: USER_ROLES, enumName: 'user_role', default: 'client' })
  role: UserRole

  @Column({ type: 'varchar', array: true, default: () => "'{}'" })
  abilities: Ability[]

  @Column({ type: 'varchar', nullable: true })
  avatarUrl: string | null

  @Column({ type: 'varchar', nullable: true })
  googleId: string | null

  @Column({ type: 'timestamptz', nullable: true })
  emailVerifiedAt: Date | null

  @Column({ type: 'boolean', default: true })
  isActive: boolean

  /** #endregion */

  /** #region Hooks */
  /**
   * Hashes the password (argon2id) before every insert or update that carries one.
   * Set `password` only to a new password in clear: a user saved with the hash it was loaded with
   * would be hashed twice and could no longer sign in.
   */
  @BeforeInsert()
  @BeforeUpdate()
  async hashPassword(): Promise<void> {
    if (this.password) this.password = await Bun.password.hash(this.password, { algorithm: 'argon2id' })
  }

  /** Gives the user their role's abilities (ROLE_ABILITIES in @bookie/kit) when the account is created. */
  @BeforeInsert()
  assignAbilitiesByRole(): void {
    this.abilities = [...ROLE_ABILITIES[this.role ?? 'client']]
  }
  /** #endregion */

  /** #region Abilities */
  /** Adds an ability. Returns false if the user already had it. */
  addAbility(ability: Ability): boolean {
    if (!this.abilities) this.abilities = []
    if (this.abilities.includes(ability)) return false
    this.abilities.push(ability)
    return true
  }

  /** Removes an ability. Returns false if the user didn't have it. */
  removeAbility(ability: Ability): boolean {
    if (!this.abilities?.includes(ability)) return false
    this.abilities = this.abilities.filter((a) => a !== ability)
    return true
  }
  /** #endregion */

  /** #region Password */
  /**
   * Checks a password in clear against the stored hash. False if the user has no password.
   * The password isn't loaded by default (`select: false`): select it explicitly before calling this.
   */
  async comparePassword(password: string): Promise<boolean> {
    if (!this.password) return false
    return Bun.password.verify(password, this.password)
  }
  /** #endregion */

  /** #region Serialization */
  /** The user as the API sends it (User in @bookie/kit): no password, dates as ISO 8601 strings. */
  to(): User {
    return {
      id: this.id,
      email: this.email,
      firstName: this.firstName,
      lastName: this.lastName,
      role: this.role,
      abilities: this.abilities,
      avatarUrl: this.avatarUrl,
      googleId: this.googleId,
      emailVerifiedAt: this.emailVerifiedAt?.toISOString() ?? null,
      isActive: this.isActive,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
    }
  }
  /** #endregion */
}
