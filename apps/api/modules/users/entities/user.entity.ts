import { BeforeInsert, BeforeUpdate, Column, Entity, Index, Unique } from 'typeorm'

import { PLANS, ROLE_ABILITIES, USER_ROLES } from '@bookie/kit'
import type { Ability, Plan, User, UserRole } from '@bookie/kit'

import { BaseEntity } from '@/database/entities/base.entity'

/**
 * An account of any kind: the admin, business members (owner, manager, staff) and clients.
 * - Column types are always given: TypeORM can't read `string | null` from decorator metadata.
 * - Never sent as is: the API answers with a {@link User}, made by {@link UserEntity | to()}.
 * - Emails and Google ids are unique (`users_email_unique`, `users_google_id_unique`).
 * - A placeholder is a customer a business booked for: a name and a phone number, without an email, so
 *   nobody can sign in to it. Whoever signs up with the number takes over its bookings, and it goes.
 * - A deleted account with bookings is kept for them only, emptied: no email, password, Google account,
 *   phone or picture (`UsersService`).
 * - A phone number is unique (`users_phone_held_unique`) among clients, placeholders and verified
 *   accounts. Another account not verified yet doesn't hold its number.
 */
@Entity('users')
@Unique('users_email_unique', ['email'])
@Unique('users_google_id_unique', ['googleId'])
@Index('users_phone_held_unique', ['phone'], { unique: true, where: "role = 'client' OR email_verified_at IS NOT NULL" })
export class UserEntity extends BaseEntity {
  //#region Properties

  /**
   * Sign-in email, unique, or `null` for a placeholder.
   * Stored trimmed and lowercased by validation.
   */
  @Column({ type: 'varchar', nullable: true })
  email: string | null

  /**
   * The argon2id hash of the password, or `null` for an account that signs in with Google only.
   * Not loaded by default (`select: false`): add `addSelect('u.password')` to a query that needs it.
   */
  @Column({ type: 'varchar', nullable: true, select: false })
  password: string | null

  /**
   * Given name.
   */
  @Column({ type: 'varchar' })
  firstName: string

  /**
   * Family name.
   */
  @Column({ type: 'varchar' })
  lastName: string

  /**
   * Phone number in the international format, or `null`.
   * Links the account to the bookings businesses made for this number. Nothing proves it's the user's.
   */
  @Column({ type: 'varchar', nullable: true })
  phone: string | null

  /**
   * What kind of account this is, one of {@link USER_ROLES}.
   * `client` unless set.
   */
  @Column({ type: 'enum', enum: USER_ROLES, enumName: 'user_role', default: 'client' })
  role: UserRole

  /**
   * What the user may do, named `resource:action`.
   * Filled from the role on insert ({@link UserEntity#assignAbilitiesByRole}), then changed one by one with
   * {@link UserEntity#addAbility} and {@link UserEntity#removeAbility}. When a business changes the role of
   * someone on its staff, the new role's abilities replace them (`StaffService`).
   */
  @Column({ type: 'varchar', array: true, default: () => "'{}'" })
  abilities: Ability[]

  /**
   * The plan the user is on, one of {@link PLANS}.
   * `standard` unless an administrator changes it. Only an owner's matters: it limits their businesses.
   */
  @Column({ type: 'enum', enum: PLANS, enumName: 'user_plan', default: 'standard' })
  plan: Plan

  /**
   * URL of the profile picture, or `null` for none.
   */
  @Column({ type: 'varchar', nullable: true })
  avatarUrl: string | null

  /**
   * The Google account's id (`sub`) once linked, or `null`.
   * Unique: one Google account signs in to one user.
   */
  @Column({ type: 'varchar', nullable: true })
  googleId: string | null

  /**
   * When the email was confirmed, or `null` while it isn't.
   */
  @Column({ type: 'timestamptz', nullable: true })
  emailVerifiedAt: Date | null

  /**
   * When the last verification email was sent, or `null` if none was.
   * Spaces the emails out (`AUTH_EMAIL_COOLDOWN`). Internal: not part of the {@link User} the API sends.
   */
  @Column({ type: 'timestamptz', nullable: true })
  verificationEmailSentAt: Date | null

  /**
   * When the last password reset email was sent, or `null` if none was.
   * Spaces the emails out (`AUTH_EMAIL_COOLDOWN`). Internal: not part of the {@link User} the API sends.
   */
  @Column({ type: 'timestamptz', nullable: true })
  passwordResetEmailSentAt: Date | null

  /**
   * Whether the account is enabled; `false` for a disabled one.
   */
  @Column({ type: 'boolean', default: true })
  isActive: boolean

  //#endregion

  //#region Hooks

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

  /**
   * Gives the user their role's abilities when the account is created.
   * Replaces any `abilities` set before the insert with {@link ROLE_ABILITIES} of the role.
   */
  @BeforeInsert()
  assignAbilitiesByRole(): void {
    this.abilities = [...ROLE_ABILITIES[this.role ?? 'client']]
  }

  //#endregion

  //#region Abilities

  /**
   * Adds an ability, in memory: save the user to keep it.
   *
   * @param ability The ability to give.
   * @returns `true` if it was added; `false` if the user already had it.
   */
  addAbility(ability: Ability): boolean {
    if (!this.abilities) this.abilities = []
    if (this.abilities.includes(ability)) return false
    this.abilities.push(ability)
    return true
  }

  /**
   * Removes an ability, in memory: save the user to keep it.
   *
   * @param ability The ability to take away.
   * @returns `true` if it was removed; `false` if the user didn't have it.
   */
  removeAbility(ability: Ability): boolean {
    if (!this.abilities?.includes(ability)) return false
    this.abilities = this.abilities.filter((a) => a !== ability)
    return true
  }

  //#endregion

  //#region Password

  /**
   * Checks a password in clear against the stored hash.
   * The password isn't loaded by default (`select: false`): select it explicitly before calling this,
   * or every check fails.
   *
   * @param password The password in clear.
   * @returns `true` if it matches; `false` otherwise, or if the user has no password.
   */
  async comparePassword(password: string): Promise<boolean> {
    if (!this.password) return false
    return Bun.password.verify(password, this.password)
  }

  //#endregion

  //#region Serialization

  /**
   * The user as the API sends it.
   * Not for a placeholder, which has no email: `UsersService` never gives one.
   *
   * @returns A {@link User}: every column but the password and the `…EmailSentAt` ones, dates as ISO 8601 strings.
   */
  to(): User {
    return {
      id: this.id,
      email: this.email!,
      firstName: this.firstName,
      lastName: this.lastName,
      phone: this.phone,
      role: this.role,
      abilities: this.abilities,
      plan: this.plan,
      avatarUrl: this.avatarUrl,
      googleId: this.googleId,
      emailVerifiedAt: this.emailVerifiedAt?.toISOString() ?? null,
      isActive: this.isActive,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
    }
  }

  //#endregion
}
