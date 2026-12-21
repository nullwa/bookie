import { createHash } from 'node:crypto'

import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { IsNull, LessThan, Repository } from 'typeorm'

import type { CreateUserDto, GoogleProfile, User } from '@bookie/kit'

import { UserTokenEntity } from '@/modules/users/entities/user-token.entity'
import { UserEntity } from '@/modules/users/entities/user.entity'

/**
 * Reads and writes accounts (`users`) and their refresh tokens (`user_tokens`).
 * Every method returns plain {@link User} objects, never entities, so a password hash can't leak into
 * a response. Refresh tokens go in and out in clear: only their {@link hashToken | hash} is stored.
 */
@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(UserEntity) private readonly _userRepository: Repository<UserEntity>,
    @InjectRepository(UserTokenEntity) private readonly _userTokenRepository: Repository<UserTokenEntity>
  ) {}

  /** #region Users */

  /**
   * Creates an account.
   * The entity hashes the password and gives the role's abilities before the insert
   * (see {@link UserEntity#hashPassword} and {@link UserEntity#assignAbilitiesByRole}).
   *
   * @param dto The new account, already validated by `createUserSchema`.
   * @returns The saved user, with its id, defaults and timestamps.
   * @throws QueryFailedError on the `users_email_unique` constraint when the email is taken; the
   * exception filter answers it as `EMAIL_ALREADY_USED` (`PG_CONSTRAINT_ERRORS` in `@bookie/kit`).
   */
  async create(dto: CreateUserDto): Promise<User> {
    const user: UserEntity = await this._userRepository.save(this._userRepository.create(dto))
    return user.to()
  }

  /**
   * Checks an email and password pair, for sign-in.
   * An unknown email still costs one hash check ({@link timingHash}), so the answer takes as long
   * either way and its timing doesn't reveal whether the account exists.
   *
   * @param email The email, already trimmed and lowercased by validation.
   * @param password The password in clear.
   * @returns The user if the password matches; `null` for an unknown email, a wrong password, or an
   * account without a password (Google only).
   */
  async checkPassword(email: string, password: string): Promise<User | null> {
    const user = await this._userRepository.createQueryBuilder('u').addSelect('u.password').where('u.email = :email', { email }).getOne()

    if (!user) {
      await Bun.password.verify(password, await timingHash())
      return null
    }
    return (await user.comparePassword(password)) ? user.to() : null
  }

  /**
   * Finds a user by id, e.g. the `sub` of a token.
   *
   * @param id The user's id.
   * @returns The user, or `null` if there is none.
   */
  async findById(id: number): Promise<User | null> {
    const user = await this._userRepository.findOneBy({ id })
    return user?.to() ?? null
  }

  /**
   * Finds a user by email.
   *
   * @param email The email, already trimmed and lowercased by validation.
   * @returns The user, or `null` if there is none.
   */
  async findByEmail(email: string): Promise<User | null> {
    const user = await this._userRepository.findOneBy({ email })
    return user?.to() ?? null
  }

  /**
   * Whether a user can sign in with a password.
   *
   * @param id The user's id.
   * @returns `true` if the account has a password; `false` if it signs in with Google only, or if
   * there is no such user.
   */
  async hasPassword(id: number): Promise<boolean> {
    const user = await this._withPassword(id)
    return Boolean(user?.password)
  }

  /**
   * Marks a user's email address as verified, now.
   * Only while the account still has that address, so a link sent to an old address confirms nothing.
   * Verifying twice is fine: the first date is kept.
   *
   * @param id The user's id.
   * @param email The address the link was sent to.
   * @returns `true` if the account has this address (now verified); `false` if there is no such
   * account, or its address has changed.
   */
  async verifyEmail(id: number, email: string): Promise<boolean> {
    const { affected } = await this._userRepository.update({ id, email, emailVerifiedAt: IsNull() }, { emailVerifiedAt: new Date() })
    return Boolean(affected) || this._userRepository.existsBy({ id, email })
  }

  /**
   * Claims the right to send a user a verification email now, at most once per cooldown.
   * Atomic: of two requests racing for the same user, only one gets `true`. Records the time of the
   * claim, which starts the next cooldown.
   *
   * @param id The user's id.
   * @param cooldown The least time between two emails, in seconds.
   * @returns `true` if the email may be sent; `false` if the address is already verified, or the last
   * email is more recent than the cooldown.
   */
  claimVerificationEmail(id: number, cooldown: number): Promise<boolean> {
    return this._claimEmail(id, 'verification_email_sent_at', cooldown, 'email_verified_at IS NULL')
  }

  /**
   * Claims the right to send a user a password reset email now, at most once per cooldown.
   * Atomic, like {@link UsersService#claimVerificationEmail}.
   *
   * @param id The user's id.
   * @param cooldown The least time between two emails, in seconds.
   * @returns `true` if the email may be sent; `false` for a deactivated account, or if the last email is
   * more recent than the cooldown.
   */
  claimPasswordResetEmail(id: number, cooldown: number): Promise<boolean> {
    return this._claimEmail(id, 'password_reset_email_sent_at', cooldown, 'is_active')
  }

  /**
   * The stamp of a user's current password, which a password reset token carries.
   *
   * @param id The user's id.
   * @returns The stamp (see {@link passwordStamp}), or `null` if there is no such user.
   */
  async passwordStampOf(id: number): Promise<string | null> {
    const user = await this._withPassword(id)
    return user ? passwordStamp(user.password) : null
  }

  /**
   * Sets a new password with a reset token's stamp, which must match the current password's.
   * Also marks the address verified: the reset link proved the user reads it. The entity hashes the
   * new password ({@link UserEntity#hashPassword}), which changes the stamp, so the token works once.
   *
   * @param id The user's id.
   * @param stamp The stamp the reset token carries.
   * @param password The new password in clear.
   * @returns The user, or `null` if there is none or the stamp doesn't match (the password has changed
   * since the link was sent).
   */
  async resetPassword(id: number, stamp: string, password: string): Promise<User | null> {
    const user = await this._withPassword(id)
    if (!user || passwordStamp(user.password) !== stamp) return null

    user.password = password
    user.emailVerifiedAt ??= new Date()
    return (await this._userRepository.save(user)).to()
  }

  /**
   * Sets a new password, once the current one is checked.
   * The entity hashes the new password ({@link UserEntity#hashPassword}).
   *
   * @param id The user's id.
   * @param currentPassword The current password in clear.
   * @param password The new password in clear.
   * @returns The user, or `null` if there is none, the current password is wrong, or the account has
   * no password (Google only).
   */
  async changePassword(id: number, currentPassword: string, password: string): Promise<User | null> {
    const user = await this._withPassword(id)
    if (!user || !(await user.comparePassword(currentPassword))) return null

    user.password = password
    return (await this._userRepository.save(user)).to()
  }

  /**
   * Deactivates or reactivates an account.
   * A deactivated user can't sign in, refresh their tokens or read their profile; sign them out
   * everywhere too ({@link UsersService#revokeAllTokens}).
   *
   * @param id The user's id.
   * @param isActive `false` to deactivate, `true` to reactivate.
   * @returns The user as it is now, or `null` if there is none.
   */
  async setActive(id: number, isActive: boolean): Promise<User | null> {
    await this._userRepository.update({ id }, { isActive })
    return this.findById(id)
  }

  /**
   * A user with their password hash, which isn't loaded by default (`select: false`).
   *
   * @param id The user's id.
   * @returns The entity, password included, or `null` if there is none.
   */
  private _withPassword(id: number): Promise<UserEntity | null> {
    return this._userRepository.createQueryBuilder('u').addSelect('u.password').where('u.id = :id', { id }).getOne()
  }

  /**
   * Records an email of some kind as sent now, unless the last one is more recent than the cooldown.
   * One atomic update, so of two requests racing for the same user, only one wins.
   *
   * @param id The user's id.
   * @param column The column that keeps when this kind of email was last sent.
   * @param cooldown The least time between two emails, in seconds.
   * @param condition SQL the user must also match, e.g. `email_verified_at IS NULL`.
   * @returns `true` if the email may be sent.
   */
  private async _claimEmail(id: number, column: 'verification_email_sent_at' | 'password_reset_email_sent_at', cooldown: number, condition: string): Promise<boolean> {
    const { affected } = await this._userRepository
      .createQueryBuilder()
      .update()
      .set({ [column === 'verification_email_sent_at' ? 'verificationEmailSentAt' : 'passwordResetEmailSentAt']: new Date() })
      .where(`id = :id AND ${condition}`, { id })
      .andWhere(`(${column} IS NULL OR ${column} <= :since)`, { since: new Date(Date.now() - cooldown * 1000) })
      .execute()
    return Boolean(affected)
  }

  /** #endregion */

  /** #region Google */

  /**
   * Finds or makes the account a Google profile signs in to.
   * - An account already linked to this Google account (`google_id`) is used, whatever its email now.
   * - An account with the same email is linked to it. If its address was never verified, whoever
   *   registered it never proved they own it: its password is removed and its sessions revoked, so
   *   only the Google account's owner keeps access. The address is marked verified.
   * - Otherwise a `client` account is created, verified, without a password.
   *
   * Only call it with a profile whose email Google verified (`emailVerified`).
   *
   * @param profile What the Google ID token says.
   * @returns The user, or `null` if the email belongs to an account linked to another Google account.
   */
  async signInWithGoogle(profile: GoogleProfile): Promise<User | null> {
    const linked = await this._userRepository.findOneBy({ googleId: profile.sub })
    if (linked) return linked.to()

    const user = await this._userRepository.findOneBy({ email: profile.email })
    if (!user) {
      const { sub: googleId, email, firstName, lastName, avatarUrl } = profile
      return (await this._userRepository.save(this._userRepository.create({ email, firstName, lastName, avatarUrl, googleId, emailVerifiedAt: new Date() }))).to()
    }
    if (user.googleId) return null

    const unproven = !user.emailVerifiedAt
    await this._userRepository.update(
      { id: user.id },
      {
        googleId: profile.sub,
        emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
        avatarUrl: user.avatarUrl ?? profile.avatarUrl,
        // `update` skips the entity hooks, so `null` is stored as is: no password.
        ...(unproven && { password: null }),
      }
    )
    if (unproven) await this.revokeAllTokens(user.id)
    return this.findById(user.id)
  }

  /** #endregion */

  /** #region Refresh tokens */

  /**
   * Stores a refresh token given at sign-in or refresh.
   * Expired ones are deleted by {@link UsersService#deleteExpiredTokens}, every hour.
   *
   * @param userId The user the token was given to.
   * @param token The refresh token in clear; only its hash is stored.
   * @param expiresAt When the token expires, the same as its `exp` claim.
   */
  async addToken(userId: number, token: string, expiresAt: Date): Promise<void> {
    await this._userTokenRepository.insert({ userId, tokenHash: hashToken(token), expiresAt })
  }

  /**
   * Deletes every expired refresh token, used or not, of every user.
   * They can't be used anymore, and a used one no longer needs keeping for theft detection once it
   * has expired.
   *
   * @returns How many tokens were deleted.
   */
  async deleteExpiredTokens(): Promise<number> {
    const { affected } = await this._userTokenRepository.delete({ expiresAt: LessThan(new Date()) })
    return affected ?? 0
  }

  /**
   * Marks a stored refresh token as used, so it can be swapped once and only once.
   * The update is atomic: of two requests racing with the same token, only one gets `true`.
   *
   * A token used a second time was most likely stolen: the thief or the user already swapped it.
   * Every refresh token of its user is then deleted ({@link UsersService#revokeAllTokens}), so both must sign in
   * again.
   *
   * @param token The refresh token in clear.
   * @returns `true` the first time; `false` if the token isn't stored (signed out, expired and
   * cleared, or never given) or was already used.
   */
  async consumeToken(token: string): Promise<boolean> {
    const tokenHash = hashToken(token)
    const { affected } = await this._userTokenRepository.update({ tokenHash, usedAt: IsNull() }, { usedAt: new Date() })
    if (affected) return true

    const reused = await this._userTokenRepository.findOneBy({ tokenHash })
    if (reused) await this.revokeAllTokens(reused.userId)
    return false
  }

  /**
   * Deletes every refresh token of a user (sign out everywhere, or a detected theft).
   * Their devices are signed out once their access tokens expire (`AUTH_ACCESS_TTL`): access tokens
   * aren't stored, so they can't be revoked earlier.
   *
   * @param userId The user to sign out.
   * @returns How many tokens were deleted.
   */
  async revokeAllTokens(userId: number): Promise<number> {
    const { affected } = await this._userTokenRepository.delete({ userId })
    return affected ?? 0
  }

  /**
   * Deletes one stored refresh token (sign out on this device).
   * An unknown token is ignored.
   *
   * @param token The refresh token in clear.
   */
  async deleteToken(token: string): Promise<void> {
    await this._userTokenRepository.delete({ tokenHash: hashToken(token) })
  }

  /** #endregion */
}

/** #region Helpers */

/**
 * How a refresh token is stored and looked up: its SHA-256, in hex.
 * A fast hash is enough here, unlike for passwords: a signed JWT is long and random, so it can't be
 * guessed from its hash.
 *
 * @param token The refresh token in clear.
 * @returns The 64-character hex digest stored in `user_tokens.token_hash`.
 */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/**
 * A short fingerprint of a password hash, carried by password reset tokens.
 * It changes whenever the password does, so a reset token works once and older ones stop working.
 * It reveals nothing usable: 16 hex characters of the SHA-256 of an argon2id hash.
 *
 * @param hash The stored password hash, or `null` for an account without a password.
 * @returns The stamp.
 */
const passwordStamp = (hash: string | null) =>
  createHash('sha256')
    .update(hash ?? '')
    .digest('hex')
    .slice(0, 16)

/**
 * Cache of {@link timingHash}.
 * Created on first use, then shared by every call.
 */
let timingHashPromise: Promise<string> | undefined

/**
 * An argon2id hash of a random value, checked against when the email is unknown.
 * It makes {@link UsersService#checkPassword} take as long as for a real account. Made once, the
 * first time it's needed, so startup doesn't pay for it.
 *
 * @returns The hash, the same on every call.
 */
const timingHash = () => (timingHashPromise ??= Bun.password.hash(crypto.randomUUID(), { algorithm: 'argon2id' }))

/** #endregion */
