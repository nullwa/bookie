import { BeforeInsert, BeforeUpdate, Column, Entity, Unique } from 'typeorm'

import { ROLE_ABILITIES, USER_ROLES } from '@bookie/kit'
import type { Ability, UserRole } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'

/**
 * Accounts of every kind: admin, business members (owner, manager, staff) and clients.
 * Column types are always given: TypeORM can't read `string | null` from decorator metadata.
 */
@Entity('users')
@Unique('users_email_unique', ['email'])
@Unique('users_google_id_unique', ['googleId'])
export class UserEntity extends BaseEntity {
  @Column({ type: 'string' })
  email: string

  @Column({ type: 'string', nullable: true, select: false })
  password: string

  @Column({ type: 'string' })
  firstName: string

  @Column({ type: 'string' })
  lastName: string

  @Column({ type: 'enum', enum: USER_ROLES, enumName: 'user_role', default: 'client' })
  role: UserRole

  @Column({ type: 'string', array: true, default: () => "'{}'" })
  abilities: Ability[]

  @Column({ type: 'string', nullable: true })
  avatarUrl: string | null

  @Column({ type: 'string', nullable: true })
  googleId: string | null

  @Column({ type: 'timestamptz', nullable: true })
  emailVerifiedAt: Date | null

  @Column({ type: 'boolean', default: true })
  isActive: boolean

  /**
   * @description Hashes the user's password (argon2id) before inserting or updating the user entity in the database
   * A password that is already a hash is left alone, so saving a user loaded with its password doesn't hash it twice
   * @returns {Promise<void>} A promise that resolves when the password has been hashed and updated in the user entity
   */
  @BeforeInsert()
  @BeforeUpdate()
  public hashPassword = async (): Promise<void> => {
    if (this.password && !this.password.startsWith('$argon2')) {
      this.password = await Bun.password.hash(this.password, { algorithm: 'argon2id' })
    }
  }

  /**
   * @description Assigns abilities to the user based on their role before inserting the user entity in the database
   * @returns {void}
   */
  @BeforeInsert()
  public assignAbilitiesByRole = (): void => {
    this.abilities = [...ROLE_ABILITIES[this.role ?? 'client']]
  }

  /**
   * @description Adds an ability to the user
   * @param {Ability} ability The ability to add
   * @returns {boolean} True if the ability was added, false if the user already had it
   */
  public addAbility = (ability: Ability): boolean => {
    if (!this.abilities) this.abilities = []
    if (this.abilities.includes(ability)) return false
    this.abilities.push(ability)
    return true
  }

  /**
   * @description Removes an ability from the user
   * @param {Ability} ability The ability to remove
   * @returns {boolean} True if the ability was removed, false if the user didn't have it
   */
  public removeAbility = (ability: Ability): boolean => {
    if (!this.abilities || !this.abilities.includes(ability)) return false
    this.abilities = this.abilities.filter((a) => a !== ability)
    return true
  }

  /**
   * @description Compares the provided password with the user's hashed password
   * The password is not loaded by default (select: false): select it explicitly before calling this
   * @param {string} password The password to compare
   * @returns {Promise<boolean>} True if the passwords match, false otherwise (or if the user has no password)
   */
  public comparePassword = async (password: string): Promise<boolean> => {
    if (!this.password) return false
    return await Bun.password.verify(password, this.password)
  }
}
